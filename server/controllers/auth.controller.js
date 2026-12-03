import bcrypt from "bcrypt"
import crypto from "crypto"
import jwt from "jsonwebtoken"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import {
    registerSchema,
    loginSchema,
} from "../validators/batch1.validator.js"
import {
    firebaseExchangeSchema,
    requestOtpSchema,
    verifyOtpSchema,
    resetPasswordSchema,
} from "../validators/batch5.validator.js"
import { userRepository } from "../repositories/batch1.repository.js"
import { batch5Repository } from "../repositories/batch5.repository.js"
import defaultCreditService from "../services/creditService.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import defaultFirebaseAdapter from "../adapters/auth/firebaseAdmin.js"
import defaultOtpMailer from "../adapters/mail/otpMailer.js"
import { createOtpAuthService } from "../services/otpAuthService.js"
import { generateAccessToken, generateRefreshToken } from "../helpers/generateToken.js"
import { grantDailyLoginXP } from "../services/xpService.js"
import logger from "../logger/index.js"

const getCookieOptions = () => {
    const isProd = process.env.NODE_ENV === "production"
    return {
        httpOnly: true,
        secure: isProd,
        sameSite: isProd ? "none" : "lax",
    }
}

export const createAuthController = ({
    userRepo = userRepository,
    b5Repo = batch5Repository,
    creditSvc = defaultCreditService,
    cache = defaultRedisAdapter,
    firebase = defaultFirebaseAdapter,
    mailer = defaultOtpMailer,
    otpSvc = null,
} = {}) => {
    const resolvedOtpSvc =
        otpSvc || createOtpAuthService({ cache, mailer, userRepo, b5Repo })
    const issueSessionTokens = async (user) => {
        const accessToken = generateAccessToken(user)
        const refreshToken = generateRefreshToken(user)
        const rounds = Number(process.env.REFRESH_TOKEN_SALT_ROUNDS || 8)
        const hashedRefreshToken = await bcrypt.hash(refreshToken, rounds)
        await userRepo.updateRefreshToken(user.id, hashedRefreshToken)
        return { accessToken, refreshToken }
    }

    const register = asyncHandler(async (req, res) => {
        const { data, error } = registerSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const existing = await userRepo.findByEmail(data.email)
        if (existing) {
            throw new ApiError(409, "Email already in use")
        }

        const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS || 10)
        const hashedPassword = await bcrypt.hash(data.password, saltRounds)
        const ownReferralCode = `STQ-${crypto.randomBytes(3).toString("hex").toUpperCase()}`

        let referrer = null
        if (data.referralCode) {
            referrer = await userRepo.findByReferralCode(data.referralCode.toUpperCase())
        }

        const created = await userRepo.createUser({
            name: data.name,
            email: data.email,
            password: hashedPassword,
            grade: data.grade?.trim() || null,
            country: (data.country || "IN").toUpperCase(),
            referralCode: ownReferralCode,
            referredById: referrer?.id || null,
        })

        if (referrer?.id) {
            try {
                await creditSvc.grantReferralBonus({ referrerId: referrer.id, refereeId: created.id })
            } catch (err) {
                logger.error("Referral bonus failed:", err.message) // non-fatal
            }
        }

        return res
            .status(201)
            .json(new ApiResponse(201, created, "Registration successful"))
    })

    const login = asyncHandler(async (req, res) => {
        const { data, error } = loginSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const existedUser = await userRepo.findByEmail(data.email)
        const valid = existedUser?.password && (await bcrypt.compare(data.password, existedUser.password))
        if (!valid) {
            throw new ApiError(401, "Invalid email or password")
        }

        const { accessToken, refreshToken } = await issueSessionTokens(existedUser)
        await cache.del(`user-cache:${existedUser.id}`)

        try {
            await grantDailyLoginXP(existedUser.id)
        } catch (err) {
            logger.error("Daily login XP failed:", err.message) // non-fatal
        }

        const safeUser = await userRepo.findSafeById(existedUser.id)
        const cookies = getCookieOptions()

        return res
            .status(200)
            .cookie("accessToken", accessToken, cookies)
            .cookie("refreshToken", refreshToken, cookies)
            .json(new ApiResponse(200, { user: safeUser, accessToken }, "Login successful"))
    })

    const refreshSession = asyncHandler(async (req, res) => {
        const incoming = req.cookies?.refreshToken || req.body?.refreshToken
        if (!incoming) {
            throw new ApiError(401, "Refresh token missing")
        }

        let decoded
        try {
            decoded = jwt.verify(incoming, process.env.REFRESH_TOKEN_SECRET)
        } catch {
            throw new ApiError(401, "Invalid or expired refresh token")
        }

        const fullUser = await userRepo.findSafeById(decoded.userId)
        if (!fullUser) {
            throw new ApiError(401, "User session invalidated")
        }

        const { accessToken, refreshToken } = await issueSessionTokens(fullUser)
        await cache.del(`user-cache:${fullUser.id}`)
        const cookies = getCookieOptions()

        return res
            .status(200)
            .cookie("accessToken", accessToken, cookies)
            .cookie("refreshToken", refreshToken, cookies)
            .json(new ApiResponse(200, { user: fullUser, accessToken }, "Session refreshed"))
    })

    const logout = asyncHandler(async (req, res) => {
        await userRepo.updateRefreshToken(req.user.id, null)
        await cache.del(`user-cache:${req.user.id}`)
        const cookies = getCookieOptions()

        return res
            .status(200)
            .clearCookie("accessToken", cookies)
            .clearCookie("refreshToken", cookies)
            .json(new ApiResponse(200, {}, "Logged out successfully"))
    })

    const getMe = asyncHandler(async (req, res) => {
        const credits = await creditSvc.getCreditBalance(req.user)
        return res
            .status(200)
            .json(new ApiResponse(200, { ...req.user, credits }, "User verified"))
    })

    const firebaseLogin = asyncHandler(async (req, res) => {
        const { data, error } = firebaseExchangeSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const fb = await firebase.verifyIdToken(data.idToken)
        let account = await b5Repo.findUserByFirebaseOrEmail({
            firebaseUid: fb.uid,
            email: fb.email,
        })

        if (!account) {
            const ownReferralCode = `STQ-${crypto.randomBytes(3).toString("hex").toUpperCase()}`
            let referrer = null
            if (data.referralCode) {
                referrer = await userRepo.findByReferralCode(data.referralCode.toUpperCase())
            }
            account = await userRepo.createUser({
                firebaseUid: fb.uid,
                name: fb.name,
                email: fb.email,
                password: null,
                emailVerified: fb.emailVerified,
                country: (data.country || "IN").toUpperCase(),
                referralCode: ownReferralCode,
                referredById: referrer?.id || null,
            })
            if (referrer?.id) {
                try {
                    await creditSvc.grantReferralBonus({ referrerId: referrer.id, refereeId: account.id })
                } catch (err) {
                    logger.error("Firebase referral bonus failed:", err.message)
                }
            }
        } else if (!account.firebaseUid) {
            account = await b5Repo.linkFirebaseAccount({
                userId: account.id,
                firebaseUid: fb.uid,
                emailVerified: fb.emailVerified || account.emailVerified,
            })
        }

        const { accessToken, refreshToken } = await issueSessionTokens(account)
        await cache.del(`user-cache:${account.id}`)
        try {
            await grantDailyLoginXP(account.id)
        } catch (err) {
            logger.error("Daily login XP failed:", err.message)
        }

        const cookies = getCookieOptions()
        return res
            .status(200)
            .cookie("accessToken", accessToken, cookies)
            .cookie("refreshToken", refreshToken, cookies)
            .json(new ApiResponse(200, { user: account, provider: fb.provider, accessToken }, "Firebase OAuth verified"))
    })

    const requestOtp = asyncHandler(async (req, res) => {
        const { data, error } = requestOtpSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const out = await resolvedOtpSvc.requestOtp(data)
        return res.status(200).json(new ApiResponse(200, out, "OTP verification code dispatched"))
    })

    const verifyOtp = asyncHandler(async (req, res) => {
        const { data, error } = verifyOtpSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const out = await resolvedOtpSvc.verifyOtp(data)
        return res.status(200).json(new ApiResponse(200, out, "OTP verified"))
    })

    const resetPassword = asyncHandler(async (req, res) => {
        const { data, error } = resetPasswordSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const out = await resolvedOtpSvc.resetPasswordWithOtp(data)
        return res.status(200).json(new ApiResponse(200, out, "Password updated successfully"))
    })

    return {
        register,
        login,
        firebaseLogin,
        requestOtp,
        verifyOtp,
        resetPassword,
        refreshSession,
        logout,
        getMe,
    }
}

const defaultAuthController = createAuthController()
export const {
    register,
    login,
    firebaseLogin,
    requestOtp,
    verifyOtp,
    resetPassword,
    refreshSession,
    logout,
    getMe,
} = defaultAuthController
