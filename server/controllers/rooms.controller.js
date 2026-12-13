import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import { createRealtimeRoomService } from "../services/realtimeRoomService.js"
import {
    createRoomSchema,
    updateRoomSchema,
    joinRoomSchema,
    sendRoomMessageSchema,
    editMessageSchema,
    reactMessageSchema,
    memberUpdateSchema,
    kickMemberSchema,
    goalCreateSchema,
    goalUpdateSchema,
    shareAssetSchema,
    syncTimerSchema,
    battleStartSchema,
    battleAnswerSchema,
} from "../validators/batch4.validator.js"

export const createRoomsController = ({ roomSvc = null } = {}) => {
    const getService = (req) => {
        if (roomSvc) return roomSvc
        return createRealtimeRoomService({
            getIO: () => req.app?.get?.("io"),
            getUserSocketMap: () => req.app?.get?.("userSocketMap"),
        })
    }

    const listRooms = asyncHandler(async (req, res) => {
        const rooms = await getService(req).listMyRooms(req.user.id)
        return res.status(200).json(new ApiResponse(200, rooms, "Study rooms fetched"))
    })

    const discoverRooms = asyncHandler(async (req, res) => {
        const rooms = await getService(req).discoverPublicRooms({
            search: req.query?.q || "",
            course: req.query?.course || "",
            userId: req.user?.id || null,
        })
        return res.status(200).json(new ApiResponse(200, rooms, "Public study rooms fetched"))
    })

    const previewInvite = asyncHandler(async (req, res) => {
        const preview = await getService(req).getInvitePreview({
            inviteCode: req.params.code,
            userId: req.user?.id || null,
        })
        return res.status(200).json(new ApiResponse(200, preview, "Room invite preview fetched"))
    })

    const createRoom = asyncHandler(async (req, res) => {
        const { data, error } = createRoomSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const room = await getService(req).createRoom({
            user: req.user,
            userId: req.user.id,
            ...data,
        })
        return res.status(201).json(new ApiResponse(201, room, "Study room created"))
    })

    const joinRoom = asyncHandler(async (req, res) => {
        const { data, error } = joinRoomSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const room = await getService(req).joinByInviteCode({
            user: req.user,
            userId: req.user.id,
            inviteCode: data.inviteCode,
        })
        return res.status(200).json(new ApiResponse(200, room, "Joined study room"))
    })

    const joinPublicRoom = asyncHandler(async (req, res) => {
        const room = await getService(req).joinPublicRoom({
            user: req.user,
            userId: req.user.id,
            roomKey: req.params.roomId,
        })
        return res.status(200).json(new ApiResponse(200, room, "Joined public study room"))
    })

    const getRoomDetail = asyncHandler(async (req, res) => {
        const detail = await getService(req).getRoomDetail({
            roomKey: req.params.roomId,
            userId: req.user.id,
        })
        return res.status(200).json(new ApiResponse(200, detail, "Room details fetched"))
    })

    const updateRoom = asyncHandler(async (req, res) => {
        const { data, error } = updateRoomSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const room = await getService(req).updateRoomSettings({
            roomKey: req.params.roomId,
            userId: req.user.id,
            patch: data,
        })
        return res.status(200).json(new ApiResponse(200, room, "Study room updated"))
    })

    const deleteRoom = asyncHandler(async (req, res) => {
        const out = await getService(req).deleteRoom({
            roomKey: req.params.roomId,
            userId: req.user.id,
        })
        return res.status(200).json(new ApiResponse(200, out, "Study room deleted"))
    })

    const leaveRoom = asyncHandler(async (req, res) => {
        const out = await getService(req).leaveRoom({
            roomKey: req.params.roomId,
            user: req.user,
            userId: req.user.id,
        })
        return res.status(200).json(new ApiResponse(200, out, "Left study room"))
    })

    const regenerateInvite = asyncHandler(async (req, res) => {
        const room = await getService(req).regenerateInviteCode({
            roomKey: req.params.roomId,
            userId: req.user.id,
        })
        return res.status(200).json(new ApiResponse(200, room, "Invite code regenerated"))
    })

    const updateMember = asyncHandler(async (req, res) => {
        const { data, error } = memberUpdateSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const room = await getService(req).updateMember({
            roomKey: req.params.roomId,
            actorId: req.user.id,
            targetUserId: req.params.memberId,
            ...data,
        })
        return res.status(200).json(new ApiResponse(200, room, "Member updated"))
    })

    const kickMember = asyncHandler(async (req, res) => {
        const { data, error } = kickMemberSchema.safeParse(req.body || {})
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const room = await getService(req).kickOrBanMember({
            roomKey: req.params.roomId,
            actorId: req.user.id,
            targetUserId: req.params.memberId,
            ban: data.ban,
        })
        return res.status(200).json(new ApiResponse(200, room, data.ban ? "Member banned" : "Member removed"))
    })

    const postMessage = asyncHandler(async (req, res) => {
        const { data, error } = sendRoomMessageSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const updated = await getService(req).postMessage({
            roomKey: req.params.roomId,
            user: req.user,
            ...data,
        })
        return res.status(201).json(new ApiResponse(201, updated, "Message posted"))
    })

    const editMessage = asyncHandler(async (req, res) => {
        const { data, error } = editMessageSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const updated = await getService(req).editMessage({
            roomKey: req.params.roomId,
            userId: req.user.id,
            messageId: req.params.msgId,
            text: data.text,
        })
        return res.status(200).json(new ApiResponse(200, updated, "Message updated"))
    })

    const deleteMessage = asyncHandler(async (req, res) => {
        const updated = await getService(req).deleteMessage({
            roomKey: req.params.roomId,
            userId: req.user.id,
            messageId: req.params.msgId,
        })
        return res.status(200).json(new ApiResponse(200, updated, "Message deleted"))
    })

    const reactMessage = asyncHandler(async (req, res) => {
        const { data, error } = reactMessageSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const updated = await getService(req).toggleReaction({
            roomKey: req.params.roomId,
            userId: req.user.id,
            messageId: req.params.msgId,
            emoji: data.emoji,
        })
        return res.status(200).json(new ApiResponse(200, updated, "Reaction toggled"))
    })

    const pinMessage = asyncHandler(async (req, res) => {
        const updated = await getService(req).togglePinMessage({
            roomKey: req.params.roomId,
            userId: req.user.id,
            messageId: req.params.msgId,
        })
        return res.status(200).json(new ApiResponse(200, updated, "Pin toggled"))
    })

    const addGoal = asyncHandler(async (req, res) => {
        const { data, error } = goalCreateSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const updated = await getService(req).addGoal({
            roomKey: req.params.roomId,
            user: req.user,
            title: data.title,
        })
        return res.status(201).json(new ApiResponse(201, updated, "Goal added"))
    })

    const updateGoal = asyncHandler(async (req, res) => {
        const { data, error } = goalUpdateSchema.safeParse(req.body || {})
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const updated = await getService(req).updateGoal({
            roomKey: req.params.roomId,
            user: req.user,
            goalId: req.params.goalId,
            ...data,
        })
        return res.status(200).json(new ApiResponse(200, updated, "Goal updated"))
    })

    const deleteGoal = asyncHandler(async (req, res) => {
        const updated = await getService(req).deleteGoal({
            roomKey: req.params.roomId,
            userId: req.user.id,
            goalId: req.params.goalId,
        })
        return res.status(200).json(new ApiResponse(200, updated, "Goal deleted"))
    })

    const shareAsset = asyncHandler(async (req, res) => {
        const { data, error } = shareAssetSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const updated = await getService(req).shareAsset({
            roomKey: req.params.roomId,
            user: req.user,
            ...data,
        })
        return res.status(201).json(new ApiResponse(201, updated, "Asset shared to study room"))
    })

    const revokeAsset = asyncHandler(async (req, res) => {
        const updated = await getService(req).revokeSharedAsset({
            roomKey: req.params.roomId,
            userId: req.user.id,
            sharedAssetId: req.params.assetId,
        })
        return res.status(200).json(new ApiResponse(200, updated, "Shared asset revoked"))
    })

    const viewSharedAsset = asyncHandler(async (req, res) => {
        const payload = await getService(req).getSharedAssetContent({
            roomKey: req.params.roomId,
            userId: req.user.id,
            sharedAssetId: req.params.assetId,
        })
        return res.status(200).json(new ApiResponse(200, payload, "Shared asset fetched"))
    })

    const syncTimer = asyncHandler(async (req, res) => {
        const { data, error } = syncTimerSchema.safeParse(req.body || {})
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const timer = await getService(req).syncRoomTimer({
            roomKey: req.params.roomId,
            user: req.user,
            userId: req.user.id,
            ...data,
        })
        return res.status(200).json(new ApiResponse(200, timer, "Room timer synced"))
    })

    const startBattle = asyncHandler(async (req, res) => {
        const { data, error } = battleStartSchema.safeParse(req.body || {})
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const out = await getService(req).startBattle({
            roomKey: req.params.roomId,
            user: req.user,
            ...data,
        })
        return res.status(200).json(new ApiResponse(200, out, "Quiz battle started"))
    })

    const rematchBattle = asyncHandler(async (req, res) => {
        const out = await getService(req).rematchBattle({
            roomKey: req.params.roomId,
            user: req.user,
        })
        return res.status(200).json(new ApiResponse(200, out, "Quiz battle rematch started"))
    })

    const submitBattleAnswer = asyncHandler(async (req, res) => {
        const { data, error } = battleAnswerSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const out = await getService(req).submitBattleAnswer({
            roomKey: req.params.roomId,
            user: req.user,
            ...data,
        })
        return res.status(200).json(new ApiResponse(200, out, "Battle answer scored"))
    })

    const getLeaderboard = asyncHandler(async (req, res) => {
        const leaderboard = await getService(req).getBattleLeaderboard({
            roomKey: req.params.roomId,
            userId: req.user.id,
        })
        return res.status(200).json(new ApiResponse(200, leaderboard, "Leaderboard fetched"))
    })

    return {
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
    }
}

const defaultCtrl = createRoomsController()
export const {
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
} = defaultCtrl
