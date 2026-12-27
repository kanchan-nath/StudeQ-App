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
    updateProfileSchema,
    changePasswordSchema,
} from "../validators/batch5.validator.js"
import { userRepository } from "../repositories/batch1.repository.js"
import { batch5Repository } from "../repositories/batch5.repository.js"
import defaultCreditService from "../services/creditService.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import defaultFirebaseAdapter from "../adapters/auth/firebaseAdmin.js"
import defaultOtpMailer from "../adapters/mail/otpMailer.js"
import defaultSessionService, { parseDeviceInfo } from "../services/sessionService.js"
import defaultEmailService from "../services/emailService.js"
import { createOtpAuthService } from "../services/otpAuthService.js"
import { generateAccessToken, generateRefreshToken } from "../helpers/generateToken.js"
import { grantDailyLoginXP } from "../services/xpService.js"
import defaultPostHogAdapter from "../adapters/analytics/posthogAdapter.js"
import prisma from "../lib/prisma.js"
import logger from "../logger/index.js"

const parseDurationMs = (raw, fallbackMs) => {
    if (!raw) return fallbackMs
    if (typeof raw === "number" && Number.isFinite(raw)) return raw * 1000
    const match = String(raw).trim().match(/^(\d+)([smhd])$/i)
    if (!match) return fallbackMs
    const value = Number(match[1])
    const unit = match[2].toLowerCase()
    const multipliers = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 }
    return value * (multipliers[unit] || 1000)
}

const getCookieOptions = (maxAgeMs = null) => {
    const isProd = process.env.NODE_ENV === "production"
    return {
        httpOnly: true,
        secure: isProd,
        sameSite: isProd ? "none" : "lax",
        ...(typeof maxAgeMs === "number" && maxAgeMs > 0 ? { maxAge: maxAgeMs } : {}),
    }
}

const getAccessCookieOptions = () =>
    getCookieOptions(parseDurationMs(process.env.ACCESS_TOKEN_EXPIRY, 24 * 60 * 60 * 1000))

const getRefreshCookieOptions = () =>
    getCookieOptions(parseDurationMs(process.env.REFRESH_TOKEN_EXPIRY, 90 * 24 * 60 * 60 * 1000))

export const isAdminEmail = (email) => {
    if (!email) return false
    const norm = String(email).trim().toLowerCase()
    const raw = process.env.ADMIN_EMAILS || process.env.SMTP_USER || ""
    const list = raw
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    return list.includes(norm)
}

export const createAuthController = ({
    userRepo = userRepository,
    b5Repo = batch5Repository,
    creditSvc = defaultCreditService,
    cache = defaultRedisAdapter,
    firebase = defaultFirebaseAdapter,
    mailer = defaultOtpMailer,
    sessionSvc = defaultSessionService,
    emailSvc = defaultEmailService,
    otpSvc = null,
    db = prisma,
    analytics = defaultPostHogAdapter,
} = {}) => {
    const resolvedOtpSvc =
        otpSvc || createOtpAuthService({ cache, mailer, userRepo, b5Repo })

    const issueSessionTokens = async (user, { req = null, existingSessionId = null } = {}) => {
        let session = null
        let isNewDevice = false
        let deviceInfo = null

        if (!existingSessionId && sessionSvc?.createSession && req) {
            try {
                const created = await sessionSvc.createSession({ userId: user.id, req })
                session = created.session
                isNewDevice = created.isNewDevice
                deviceInfo = created.deviceInfo
            } catch (err) {
                logger.error("Non-fatal UserSession creation failed:", err.message)
            }
        }

        const sid = existingSessionId || session?.id || null
        const accessToken = generateAccessToken(user, sid)
        const refreshToken = generateRefreshToken(user, sid)
        const rounds = Number(process.env.REFRESH_TOKEN_SALT_ROUNDS || 8)
        const hashedRefreshToken = await bcrypt.hash(refreshToken, rounds)
        await userRepo.updateRefreshToken(user.id, hashedRefreshToken)

        if (sid && sessionSvc?.updateSessionRefreshToken) {
            await sessionSvc.updateSessionRefreshToken({ sessionId: sid, refreshToken }).catch(() => {})
        }

        return { accessToken, refreshToken, sessionId: sid, isNewDevice, deviceInfo }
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
        const cleanRefCode = data.referralCode ? data.referralCode.trim().toUpperCase() : null
        if (cleanRefCode) {
            referrer = await userRepo.findByReferralCode(cleanRefCode)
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

        // Grant one-time 50 Welcome Bonus credits (14-day expiry)
        try {
            if (creditSvc.grantWelcomeBonus) {
                await creditSvc.grantWelcomeBonus({ userId: created.id })
            }
        } catch (err) {
            logger.error("Welcome bonus failed:", err.message) // non-fatal
        }

        // Record pending referral (unlocks +100/+100 after email verification + 1st AI action)
        if (referrer?.id && referrer.id !== created.id) {
            try {
                if (creditSvc.recordPendingReferral) {
                    await creditSvc.recordPendingReferral({
                        referrerId: referrer.id,
                        refereeId: created.id,
                        referralCodeUsed: cleanRefCode,
                        emailVerified: false,
                    })
                }
            } catch (err) {
                logger.error("Pending referral record failed:", err.message) // non-fatal
            }

            // Notify referrer that their friend joined (non-fatal)
            emailSvc?.sendTemplateEmail?.({
                user: referrer,
                templateKey: "referral_joined",
                data: { friendName: created.name },
            }).catch((err) => logger.error("Referral joined email failed:", err.message))
        }

        analytics.identifyUser({
            distinctId: created.id,
            properties: { plan_id: created.planId || "free", country: created.country || "IN" },
        })
        analytics.captureEvent({
            distinctId: created.id,
            event: "user_registered",
            properties: { method: "password", country: created.country || "IN", has_referral: Boolean(referrer?.id) },
        })

        // Send Welcome + Sign-up Offer email (non-fatal)
        emailSvc?.sendTemplateEmail?.({
            user: created,
            templateKey: "welcome_offer",
            data: { welcomeCredits: 50, referralCode: ownReferralCode },
        }).catch((err) => logger.error("Welcome email failed:", err.message))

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
            if (existedUser && sessionSvc?.recordFailedLoginAttempt) {
                const info = parseDeviceInfo(req)
                const attempt = await sessionSvc.recordFailedLoginAttempt({
                    email: data.email,
                    ipAddress: info.ipAddress,
                })
                if (attempt.shouldAlertSuspicious) {
                    emailSvc?.sendTemplateEmail?.({
                        user: existedUser,
                        templateKey: "suspicious_activity",
                        data: {
                            reason: `${attempt.count} failed sign-in attempts were made on your StudeQ account within 15 minutes.`,
                            eventLabel: `${attempt.count} failed login attempts`,
                            deviceName: info.deviceName,
                            ipAddress: info.ipAddress,
                            occurredAt: new Date(),
                        },
                    }).catch((err) => logger.error("Suspicious activity email failed:", err.message))
                }
            }
            throw new ApiError(401, "Invalid email or password")
        }

        await sessionSvc?.clearFailedLoginAttempts?.({ email: data.email }).catch(() => {})

        const { accessToken, refreshToken, sessionId, isNewDevice, deviceInfo } = await issueSessionTokens(
            existedUser,
            { req }
        )
        await cache.del(`user-cache:${existedUser.id}`)

        if (isNewDevice && deviceInfo) {
            emailSvc?.sendTemplateEmail?.({
                user: existedUser,
                templateKey: "new_device_login",
                data: {
                    deviceName: deviceInfo.deviceName,
                    browser: deviceInfo.browser,
                    os: deviceInfo.os,
                    ipAddress: deviceInfo.ipAddress,
                    loginAt: new Date(),
                },
            }).catch((err) => logger.error("New device login email failed:", err.message))
        }

        try {
            await grantDailyLoginXP(existedUser.id)
        } catch (err) {
            logger.error("Daily login XP failed:", err.message) // non-fatal
        }

        const safeUser = await userRepo.findSafeById(existedUser.id)
        analytics.identifyUser({
            distinctId: existedUser.id,
            properties: { plan_id: safeUser?.planId || "free", country: safeUser?.country || "IN" },
        })
        analytics.captureEvent({
            distinctId: existedUser.id,
            event: "user_logged_in",
            properties: { method: "password" },
        })
        return res
            .status(200)
            .cookie("accessToken", accessToken, getAccessCookieOptions())
            .cookie("refreshToken", refreshToken, getRefreshCookieOptions())
            .json(
                new ApiResponse(
                    200,
                    {
                        user: { ...safeUser, isAdmin: isAdminEmail(safeUser?.email) },
                        accessToken,
                        refreshToken,
                        sessionId,
                    },
                    "Login successful"
                )
            )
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

        if (decoded.sid && sessionSvc?.isSessionRevoked) {
            const revoked = await sessionSvc.isSessionRevoked(decoded.sid)
            if (revoked) {
                throw new ApiError(401, "Session has been signed out. Please log in again.")
            }
        }

        const fullUser = await userRepo.findSafeById(decoded.userId)
        if (!fullUser) {
            throw new ApiError(401, "User session invalidated")
        }

        const { accessToken, refreshToken } = await issueSessionTokens(fullUser, {
            existingSessionId: decoded.sid || null,
        })
        await cache.del(`user-cache:${fullUser.id}`)
        return res
            .status(200)
            .cookie("accessToken", accessToken, getAccessCookieOptions())
            .cookie("refreshToken", refreshToken, getRefreshCookieOptions())
            .json(
                new ApiResponse(
                    200,
                    {
                        user: { ...fullUser, isAdmin: isAdminEmail(fullUser.email) },
                        accessToken,
                        refreshToken,
                    },
                    "Session refreshed"
                )
            )
    })

    const logout = asyncHandler(async (req, res) => {
        if (req.sessionId && sessionSvc?.revokeSession) {
            await sessionSvc.revokeSession({ userId: req.user.id, sessionId: req.sessionId }).catch(() => {})
        }
        await userRepo.updateRefreshToken(req.user.id, null)
        await cache.del(`user-cache:${req.user.id}`)
        const cookies = getCookieOptions()

        return res
            .status(200)
            .clearCookie("accessToken", cookies)
            .clearCookie("refreshToken", cookies)
            .json(new ApiResponse(200, {}, "Logged out successfully"))
    })

    const listSessions = asyncHandler(async (req, res) => {
        const sessions = await sessionSvc.listActiveSessions({
            userId: req.user.id,
            currentSessionId: req.sessionId || null,
        })
        return res
            .status(200)
            .json(new ApiResponse(200, { sessions, totalActive: sessions.length }, "Active devices loaded"))
    })

    const revokeDeviceSession = asyncHandler(async (req, res) => {
        const { sessionId } = req.params
        if (!sessionId) {
            throw new ApiError(400, "Session ID is required")
        }
        const revoked = await sessionSvc.revokeSession({
            userId: req.user.id,
            sessionId,
        })
        if (!revoked) {
            throw new ApiError(404, "Active session not found")
        }
        return res
            .status(200)
            .json(new ApiResponse(200, { sessionId: revoked.id, revokedAt: revoked.revokedAt }, "Device signed out"))
    })

    const revokeAllDeviceSessions = asyncHandler(async (req, res) => {
        const includeCurrent = Boolean(req.body?.includeCurrent)
        const result = await sessionSvc.revokeAllSessions({
            userId: req.user.id,
            exceptSessionId: includeCurrent ? null : req.sessionId || null,
        })

        const info = parseDeviceInfo(req)
        emailSvc?.sendTemplateEmail?.({
            user: req.user,
            templateKey: "all_devices_logged_out",
            data: {
                revokedCount: result.revokedCount,
                revokedAt: new Date(),
                deviceName: info.deviceName,
            },
        }).catch((err) => logger.error("All devices logged out email failed:", err.message))

        const cookies = getCookieOptions()
        if (includeCurrent) {
            res.clearCookie("accessToken", cookies).clearCookie("refreshToken", cookies)
        }

        return res
            .status(200)
            .json(
                new ApiResponse(
                    200,
                    { revokedCount: result.revokedCount, signedOutCurrent: includeCurrent },
                    includeCurrent ? "Signed out of all devices" : "Signed out of all other devices"
                )
            )
    })

    const getMe = asyncHandler(async (req, res) => {
        const credits = await creditSvc.getCreditBalance(req.user)
        return res
            .status(200)
            .json(
                new ApiResponse(
                    200,
                    { ...req.user, isAdmin: isAdminEmail(req.user?.email), credits },
                    "User verified"
                )
            )
    })

    const updateProfile = asyncHandler(async (req, res) => {
        const { data, error } = updateProfileSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const updatePayload = {}
        const allowed = [
            "name",
            "bio",
            "grade",
            "institution",
            "country",
            "preferredCurrency",
            "onboardingGoal",
            "dailyMinutes",
            "focusMinutes",
            "preferredFormat",
            "notifyEmailDigest",
            "notifyReferral",
            "notifyCreditExpiry",
            "notifyMarketing",
            "notifyProductUpdates",
        ]
        for (const key of allowed) {
            if (data[key] !== undefined) {
                updatePayload[key] = key === "country" ? String(data[key]).toUpperCase() : data[key]
            }
        }

        const updated = await db.user.update({
            where: { id: Number(req.user.id) },
            data: updatePayload,
            omit: { password: true, refreshToken: true },
        })

        await cache.del(`user-cache:${req.user.id}`)
        return res.status(200).json(new ApiResponse(200, updated, "Profile & settings updated"))
    })

    const changePassword = asyncHandler(async (req, res) => {
        const { data, error } = changePasswordSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const fullUser = await userRepo.findByEmail(req.user.email)
        if (!fullUser) {
            throw new ApiError(404, "User account not found")
        }

        if (fullUser.password) {
            if (!data.currentPassword) {
                throw new ApiError(400, "Current password is required")
            }
            const ok = await bcrypt.compare(data.currentPassword, fullUser.password)
            if (!ok) {
                throw new ApiError(401, "Current password is incorrect")
            }
        }

        const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS || 10)
        const hashedPassword = await bcrypt.hash(data.newPassword, saltRounds)
        await b5Repo.updatePasswordHash({ email: fullUser.email, hashedPassword })
        await cache.del(`user-cache:${req.user.id}`)

        const info = parseDeviceInfo(req)
        emailSvc?.sendTemplateEmail?.({
            user: fullUser,
            templateKey: "password_changed",
            data: {
                changedAt: new Date(),
                deviceName: info.deviceName,
                ipAddress: info.ipAddress,
            },
        }).catch((err) => logger.error("Password changed email failed:", err.message))

        return res.status(200).json(new ApiResponse(200, {}, "Password updated successfully"))
    })

    const exportUserData = asyncHandler(async (req, res) => {
        const credits = await creditSvc.getCreditBalance(req.user)
        const referrals = creditSvc.getReferralDashboard
            ? await creditSvc.getReferralDashboard({ user: req.user })
            : null
        const ledger = creditSvc.getCreditLedger
            ? await creditSvc.getCreditLedger({ user: req.user, limit: 100 })
            : null

        const payload = {
            exportedAt: new Date().toISOString(),
            profile: {
                id: req.user.id,
                name: req.user.name,
                email: req.user.email,
                grade: req.user.grade || null,
                bio: req.user.bio || null,
                institution: req.user.institution || null,
                country: req.user.country || "IN",
                preferredCurrency: req.user.preferredCurrency || "INR",
                planId: req.user.planId || "free",
                referralCode: req.user.referralCode || null,
                createdAt: req.user.createdAt,
            },
            credits,
            referrals,
            recentTransactions: ledger?.transactions || [],
        }

        return res.status(200).json(new ApiResponse(200, payload, "User data export ready"))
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
        let isNewUser = false

        if (!account) {
            isNewUser = true
            const ownReferralCode = `STQ-${crypto.randomBytes(3).toString("hex").toUpperCase()}`
            let referrer = null
            const cleanRefCode = data.referralCode ? data.referralCode.trim().toUpperCase() : null
            if (cleanRefCode) {
                referrer = await userRepo.findByReferralCode(cleanRefCode)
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

            try {
                if (creditSvc.grantWelcomeBonus) {
                    await creditSvc.grantWelcomeBonus({ userId: account.id })
                }
            } catch (err) {
                logger.error("Firebase welcome bonus failed:", err.message)
            }

            if (referrer?.id && referrer.id !== account.id) {
                try {
                    if (creditSvc.recordPendingReferral) {
                        await creditSvc.recordPendingReferral({
                            referrerId: referrer.id,
                            refereeId: account.id,
                            referralCodeUsed: cleanRefCode,
                            emailVerified: Boolean(fb.emailVerified),
                        })
                    }
                } catch (err) {
                    logger.error("Firebase pending referral failed:", err.message)
                }

                emailSvc?.sendTemplateEmail?.({
                    user: referrer,
                    templateKey: "referral_joined",
                    data: { friendName: account.name },
                }).catch((err) => logger.error("Referral joined email failed:", err.message))
            }

            emailSvc?.sendTemplateEmail?.({
                user: account,
                templateKey: "welcome_offer",
                data: { welcomeCredits: 50, referralCode: ownReferralCode },
            }).catch((err) => logger.error("Firebase welcome email failed:", err.message))
        } else if (!account.firebaseUid) {
            account = await b5Repo.linkFirebaseAccount({
                userId: account.id,
                firebaseUid: fb.uid,
                emailVerified: fb.emailVerified || account.emailVerified,
            })
        }

        const { accessToken, refreshToken, sessionId, isNewDevice, deviceInfo } = await issueSessionTokens(
            account,
            { req }
        )
        await cache.del(`user-cache:${account.id}`)

        if (!isNewUser && isNewDevice && deviceInfo) {
            emailSvc?.sendTemplateEmail?.({
                user: account,
                templateKey: "new_device_login",
                data: {
                    deviceName: deviceInfo.deviceName,
                    browser: deviceInfo.browser,
                    os: deviceInfo.os,
                    ipAddress: deviceInfo.ipAddress,
                    loginAt: new Date(),
                },
            }).catch((err) => logger.error("Firebase new device login email failed:", err.message))
        }

        try {
            await grantDailyLoginXP(account.id)
        } catch (err) {
            logger.error("Daily login XP failed:", err.message)
        }

        analytics.identifyUser({
            distinctId: account.id,
            properties: { plan_id: account.planId || "free", country: account.country || "IN" },
        })
        analytics.captureEvent({
            distinctId: account.id,
            event: "user_logged_in",
            properties: { method: fb.provider || "oauth" },
        })

        return res
            .status(200)
            .cookie("accessToken", accessToken, getAccessCookieOptions())
            .cookie("refreshToken", refreshToken, getRefreshCookieOptions())
            .json(
                new ApiResponse(
                    200,
                    {
                        user: { ...account, isAdmin: isAdminEmail(account.email) },
                        provider: fb.provider,
                        accessToken,
                        refreshToken,
                        sessionId,
                    },
                    "Firebase OAuth verified"
                )
            )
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
        if (data.purpose === "verify_email" && creditSvc.markReferralEmailVerified) {
            try {
                const verifiedUser = await userRepo.findByEmail(data.email)
                if (verifiedUser?.id) {
                    await creditSvc.markReferralEmailVerified({ refereeId: verifiedUser.id })
                }
            } catch (err) {
                logger.warn("Referral email-verified transition skipped:", err.message)
            }
        }
        return res.status(200).json(new ApiResponse(200, out, "OTP verified"))
    })

    const resetPassword = asyncHandler(async (req, res) => {
        const { data, error } = resetPasswordSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const out = await resolvedOtpSvc.resetPasswordWithOtp(data)
        const targetUser = await userRepo.findByEmail(data.email).catch(() => null)
        if (targetUser) {
            const info = parseDeviceInfo(req)
            emailSvc?.sendTemplateEmail?.({
                user: targetUser,
                templateKey: "password_changed",
                data: {
                    changedAt: new Date(),
                    deviceName: info.deviceName,
                    ipAddress: info.ipAddress,
                },
            }).catch((err) => logger.error("Reset password confirmation email failed:", err.message))
        }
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
        listSessions,
        revokeDeviceSession,
        revokeAllDeviceSessions,
        getMe,
        updateProfile,
        changePassword,
        exportUserData,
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
    listSessions,
    revokeDeviceSession,
    revokeAllDeviceSessions,
    getMe,
    updateProfile,
    changePassword,
    exportUserData,
} = defaultAuthController
