import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import {
    registerOAuthClient,
    authorizeGet,
    getOAuthClientInfo,
    authorizeDecision,
    tokenExchange,
} from "../controllers/mcpAuth.controller.js"

export const createOAuthPublicRouter = () => {
    const router = Router()
    router.post("/register", registerOAuthClient)
    router.get("/authorize", authorizeGet)
    router.post("/token", tokenExchange)
    return router
}

export const createOAuthApiRouter = () => {
    const router = Router()
    router.get("/client-info", verifyJWT, getOAuthClientInfo)
    router.post("/authorize/decision", verifyJWT, authorizeDecision)
    return router
}

export default createOAuthPublicRouter()
