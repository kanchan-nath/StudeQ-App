import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import { listMcpTokens, createMcpToken, revokeMcpToken } from "../controllers/mcpAuth.controller.js"

const router = Router()

router.route("/").get(verifyJWT, listMcpTokens).post(verifyJWT, createMcpToken)
router.route("/:id").delete(verifyJWT, revokeMcpToken)

export default router
