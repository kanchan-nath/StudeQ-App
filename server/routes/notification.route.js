import { Router } from "express"
import jwt from "jsonwebtoken"
import {
    getCatalogAndHistory,
    handleOneClickUnsubscribe,
    handleEmailRevokeAllSessions,
    broadcastBlogPost,
    broadcastFeatureAnnouncement,
    sendStudyRoomInvite,
} from "../controllers/notification.controller.js"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import prisma from "../lib/prisma.js"

const router = Router()

/**
 * Optional JWT middleware for dual-auth admin routes:
 * allows either x-admin-secret header (scripts/CI) OR an authenticated admin user session.
 */
const optionalVerifyJWT = async (req, res, next) => {
    const token = req.cookies?.accessToken || req.header("Authorization")?.replace("Bearer ", "")
    if (!token) return next()
    try {
        const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET)
        if (decoded?.userId) {
            const user = await prisma.user.findUnique({
                where: { id: decoded.userId },
                omit: { password: true, refreshToken: true },
            })
            if (user) req.user = user
        }
    } catch {
        // Fall through so x-admin-secret can still authenticate
    }
    return next()
}

router.route("/catalog").get(verifyJWT, getCatalogAndHistory)
router.route("/unsubscribe").get(handleOneClickUnsubscribe).post(handleOneClickUnsubscribe)
router.route("/security/revoke-all").get(handleEmailRevokeAllSessions).post(handleEmailRevokeAllSessions)
router.route("/broadcast/blog").post(optionalVerifyJWT, broadcastBlogPost)
router.route("/broadcast/feature").post(optionalVerifyJWT, broadcastFeatureAnnouncement)
router.route("/study-room-invite").post(verifyJWT, sendStudyRoomInvite)

export default router
