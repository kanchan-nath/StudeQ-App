import jwt from "jsonwebtoken"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError } from "../utils/Async.js"
import prisma from "../lib/prisma.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import defaultSessionService from "../services/sessionService.js"
import { getEnvConfig } from "../configs/env.js"
import logger from "../logger/index.js"

const verifyJWT = asyncHandler(async (req, res, next) => {
    const token = req.cookies?.accessToken || req.header("Authorization")?.replace("Bearer ", "")

    if (!token) {
        throw new ApiError(401, "Unauthorized request")
    }

    let decodedToken
    try {
        decodedToken = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET)
    } catch (error) {
        if (error.name === "TokenExpiredError") {
            throw new ApiError(401, "Access token expired")
        }
        throw new ApiError(401, "Invalid access token")
    }

    if (!decodedToken?.userId) {
        throw new ApiError(401, "Invalid access token")
    }

    if (decodedToken.type && decodedToken.type !== "access") {
        throw new ApiError(401, "Invalid token type")
    }

    // Immediately reject tokens whose device session has been revoked
    if (decodedToken.sid) {
        const revoked = await defaultSessionService.isSessionRevoked(decodedToken.sid)
        if (revoked) {
            throw new ApiError(401, "Session has been signed out. Please log in again.")
        }
        req.sessionId = decodedToken.sid
    } else {
        req.sessionId = null
    }

    const cacheKey = `user-cache:${decodedToken.userId}`
    const cached = await defaultRedisAdapter.getJson(cacheKey)
    if (cached) {
        req.user = cached
        return next()
    }

    let user
    try {
        user = await prisma.user.findUnique({
            where: { id: decodedToken.userId },
            omit: {
                refreshToken: true,
                password: true,
            },
        })
    } catch (error) {
        logger.error("DB error in verifyJWT:", error)
        throw new ApiError(500, "Something went wrong, please try again")
    }

    if (!user) {
        throw new ApiError(401, "Invalid access token")
    }

    const { userCacheTtlSeconds } = getEnvConfig()
    await defaultRedisAdapter.setJson(cacheKey, user, userCacheTtlSeconds)

    req.user = user
    next()
})

export { verifyJWT }
