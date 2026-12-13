import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import {
    listRooms,
    discoverRooms,
    previewInvite,
    createRoom,
    joinRoom,
    joinPublicRoom,
    getRoomDetail,
    updateRoom,
    deleteRoom,
    leaveRoom,
    regenerateInvite,
    updateMember,
    kickMember,
    postMessage,
    editMessage,
    deleteMessage,
    reactMessage,
    pinMessage,
    addGoal,
    updateGoal,
    deleteGoal,
    shareAsset,
    revokeAsset,
    viewSharedAsset,
    syncTimer,
    startBattle,
    rematchBattle,
    submitBattleAnswer,
    getLeaderboard,
} from "../controllers/rooms.controller.js"

const router = Router()

router.route("/").get(verifyJWT, listRooms).post(verifyJWT, createRoom)
router.route("/discover").get(verifyJWT, discoverRooms)
router.route("/preview/:code").get(verifyJWT, previewInvite)
router.route("/join").post(verifyJWT, joinRoom)

router
    .route("/:roomId")
    .get(verifyJWT, getRoomDetail)
    .patch(verifyJWT, updateRoom)
    .delete(verifyJWT, deleteRoom)

router.route("/:roomId/join-public").post(verifyJWT, joinPublicRoom)
router.route("/:roomId/leave").post(verifyJWT, leaveRoom)
router.route("/:roomId/invite/regenerate").post(verifyJWT, regenerateInvite)

router.route("/:roomId/members/:memberId").patch(verifyJWT, updateMember)
router.route("/:roomId/members/:memberId/kick").post(verifyJWT, kickMember)

router.route("/:roomId/messages").post(verifyJWT, postMessage)
router
    .route("/:roomId/messages/:msgId")
    .patch(verifyJWT, editMessage)
    .delete(verifyJWT, deleteMessage)
router.route("/:roomId/messages/:msgId/react").post(verifyJWT, reactMessage)
router.route("/:roomId/messages/:msgId/pin").post(verifyJWT, pinMessage)

router.route("/:roomId/goals").post(verifyJWT, addGoal)
router
    .route("/:roomId/goals/:goalId")
    .patch(verifyJWT, updateGoal)
    .delete(verifyJWT, deleteGoal)

router.route("/:roomId/assets").post(verifyJWT, shareAsset)
router
    .route("/:roomId/assets/:assetId")
    .get(verifyJWT, viewSharedAsset)
    .delete(verifyJWT, revokeAsset)

router.route("/:roomId/timer").post(verifyJWT, syncTimer)
router.route("/:roomId/battle/start").post(verifyJWT, startBattle)
router.route("/:roomId/battle/rematch").post(verifyJWT, rematchBattle)
router.route("/:roomId/battle/answer").post(verifyJWT, submitBattleAnswer)
router.route("/:roomId/battle/leaderboard").get(verifyJWT, getLeaderboard)

export default router
