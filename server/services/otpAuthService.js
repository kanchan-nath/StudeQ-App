import bcrypt from "bcrypt"
import crypto from "crypto"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import defaultOtpMailer from "../adapters/mail/otpMailer.js"
import { ApiError } from "../utils/Async.js"

const OTP_TTL_SEC = 600
const RESET_GRANT_TTL_SEC = 600

export const createOtpAuthService = ({
    cache = defaultRedisAdapter,
    mailer = defaultOtpMailer,
    userRepo,
    b5Repo,
} = {}) => {
    const otpKey = (purpose, email) => `otp:${purpose}:${email.toLowerCase().trim()}`
    const resetGrantKey = (email) => `otp:reset-grant:${email.toLowerCase().trim()}`

    const requestOtp = async ({ email, purpose = "verify_email" }) => {
        const cleanEmail = String(email || "").toLowerCase().trim()
        const user = await userRepo.findByEmail(cleanEmail)
        if (!user) {
            // Avoid leaking whether an account exists for password resets, but enforce on verify
            if (purpose === "verify_email") {
                throw new ApiError(404, "Account not found")
            }
            return { sent: true }
        }

        const rateKey = `otp:rl:${cleanEmail}`
        const count = await cache.incr(rateKey, 60)
        if (count > 5) {
            throw new ApiError(429, "Too many OTP requests. Wait 1 minute and try again.")
        }

        const code = String(crypto.randomInt(100000, 999999))
        const hash = crypto.createHash("sha256").update(`${cleanEmail}:${code}`).digest("hex")
        await cache.setJson(otpKey(purpose, cleanEmail), { hash, attempts: 0 }, OTP_TTL_SEC)
        await mailer.sendOtpEmail({ email: cleanEmail, otp: code, purpose })
        return { sent: true, expiresInSec: OTP_TTL_SEC }
    }

    const verifyOtp = async ({ email, otp, purpose = "verify_email" }) => {
        const cleanEmail = String(email || "").toLowerCase().trim()
        const key = otpKey(purpose, cleanEmail)
        const stored = await cache.getJson(key)
        if (!stored?.hash) {
            throw new ApiError(400, "OTP expired or not requested")
        }

        if (stored.attempts >= 5) {
            await cache.del(key)
            throw new ApiError(429, "Too many incorrect OTP attempts. Request a new code.")
        }

        const incomingHash = crypto.createHash("sha256").update(`${cleanEmail}:${otp}`).digest("hex")
        const a = Buffer.from(stored.hash, "utf8")
        const b = Buffer.from(incomingHash, "utf8")
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
            await cache.setJson(key, { ...stored, attempts: stored.attempts + 1 }, OTP_TTL_SEC)
            throw new ApiError(400, "Invalid OTP code")
        }

        await cache.del(key)

        if (purpose === "verify_email") {
            const updatedUser = await b5Repo.markEmailVerified(cleanEmail)
            await cache.del(`user-cache:${updatedUser.id}`)
            return { verified: true, purpose, user: updatedUser }
        }

        await cache.setJson(resetGrantKey(cleanEmail), { granted: true }, RESET_GRANT_TTL_SEC)
        return { verified: true, purpose }
    }

    const resetPasswordWithOtp = async ({ email, otp, newPassword }) => {
        const cleanEmail = String(email || "").toLowerCase().trim()
        const granted = await cache.getJson(resetGrantKey(cleanEmail))
        if (!granted?.granted) {
            // Allow direct single-step submit using the OTP directly as well
            await verifyOtp({ email: cleanEmail, otp, purpose: "reset_password" })
        }

        await cache.del(resetGrantKey(cleanEmail))
        const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS || 10)
        const hashedPassword = await bcrypt.hash(newPassword, saltRounds)
        const updatedUser = await b5Repo.updatePasswordHash({
            email: cleanEmail,
            hashedPassword,
        })
        await cache.del(`user-cache:${updatedUser.id}`)
        return { reset: true, user: updatedUser }
    }

    return {
        requestOtp,
        verifyOtp,
        resetPasswordWithOtp,
    }
}
