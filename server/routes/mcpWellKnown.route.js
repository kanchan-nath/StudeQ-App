import { Router } from "express"
import {
    getProtectedResourceMetadata,
    getAuthorizationServerMetadata,
    getOpenAiAppsChallenge,
} from "../controllers/mcpAuth.controller.js"

const router = Router()

router.get("/oauth-protected-resource", getProtectedResourceMetadata)
router.get("/oauth-protected-resource/mcp", getProtectedResourceMetadata)
router.get("/oauth-authorization-server", getAuthorizationServerMetadata)
router.get("/openid-configuration", getAuthorizationServerMetadata)
router.get("/openai-apps-challenge", getOpenAiAppsChallenge)

export default router
