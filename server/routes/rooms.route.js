import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import {
    listRooms,
    createRoom,
    joinRoom,
    getRoomDetail,
    postMessage,
    syncTimer,
    submitBattleAnswer,
    getLeaderboard,
} from "../controllers/rooms.controller.js"

const router = Router()

router.route("/").get(verifyJWT, listRooms).post(verifyJWT, createRoom)
router.route("/join").post(verifyJWT, joinRoom)
router.route("/:roomId").get(verifyJWT, getRoomDetail)
router.route("/:roomId/messages").post(verifyJWT, postMessage)
router.route("/:roomId/timer").post(verifyJWT, syncTimer)
router.route("/:roomId/battle/answer").post(verifyJWT, submitBattleAnswer)
router.route("/:roomId/battle/leaderboard").get(verifyJWT, getLeaderboard)

export default router
