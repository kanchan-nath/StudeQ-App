import { Router } from "express"
import {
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
} from "../controllers/auth.controller.js"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import { authLimiter } from "../middlewares/rateLimiter.middleware.js"

const router = Router()

router.route("/register").post(authLimiter, register)
router.route("/login").post(authLimiter, login)
router.route("/firebase").post(authLimiter, firebaseLogin)
router.route("/request-otp").post(authLimiter, requestOtp)
router.route("/verify-otp").post(authLimiter, verifyOtp)
router.route("/forgot-password").post(authLimiter, requestOtp)
router.route("/reset-password").post(authLimiter, resetPassword)
router.route("/refresh-token").post(refreshSession)
router.route("/logout").post(authLimiter, verifyJWT, logout)
router.route("/sessions").get(verifyJWT, listSessions)
router.route("/sessions/revoke-all").post(verifyJWT, revokeAllDeviceSessions)
router.route("/sessions/:sessionId").delete(verifyJWT, revokeDeviceSession)
router.route("/me").get(verifyJWT, getMe)
router.route("/userinfo").get(verifyJWT, getMe)
router.route("/profile").patch(verifyJWT, updateProfile)
router.route("/change-password").post(verifyJWT, changePassword)
router.route("/export-data").get(verifyJWT, exportUserData)

export default router
