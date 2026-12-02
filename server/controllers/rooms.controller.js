import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import defaultRealtimeRoomService from "../services/realtimeRoomService.js"
import {
    createRoomSchema,
    sendRoomMessageSchema,
    battleAnswerSchema,
} from "../validators/batch4.validator.js"

export const createRoomsController = ({
    roomSvc = defaultRealtimeRoomService,
} = {}) => {
    const listRooms = asyncHandler(async (req, res) => {
        const rooms = await roomSvc.listMyRooms(req.user.id)
        return res.status(200).json(new ApiResponse(200, rooms, "Study rooms fetched"))
    })

    const createRoom = asyncHandler(async (req, res) => {
        const { data, error } = createRoomSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const room = await roomSvc.createRoom({ userId: req.user.id, ...data })
        return res.status(201).json(new ApiResponse(201, room, "Study room created"))
    })

    const joinRoom = asyncHandler(async (req, res) => {
        const code = req.body?.inviteCode
        if (!code) throw new ApiError(400, "inviteCode is required")
        const room = await roomSvc.joinByInviteCode({ userId: req.user.id, inviteCode: code })
        return res.status(200).json(new ApiResponse(200, room, "Joined study room"))
    })

    const getRoomDetail = asyncHandler(async (req, res) => {
        const detail = await roomSvc.getRoomDetail({
            roomKey: req.params.roomId,
            userId: req.user.id,
        })
        return res.status(200).json(new ApiResponse(200, detail, "Room details fetched"))
    })

    const postMessage = asyncHandler(async (req, res) => {
        const { data, error } = sendRoomMessageSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const updated = await roomSvc.postMessage({
            roomKey: req.params.roomId,
            user: req.user,
            text: data.text,
        })
        return res.status(201).json(new ApiResponse(201, updated, "Message posted"))
    })

    const syncTimer = asyncHandler(async (req, res) => {
        const timer = await roomSvc.syncRoomTimer({
            roomKey: req.params.roomId,
            userId: req.user.id,
            running: Boolean(req.body?.running),
            durationSec: Number(req.body?.durationSec || 1500),
        })
        return res.status(200).json(new ApiResponse(200, timer, "Room timer synced"))
    })

    const submitBattleAnswer = asyncHandler(async (req, res) => {
        const { data, error } = battleAnswerSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const out = await roomSvc.submitBattleAnswer({
            roomKey: req.params.roomId,
            user: req.user,
            ...data,
        })
        return res.status(200).json(new ApiResponse(200, out, "Battle answer scored"))
    })

    const getLeaderboard = asyncHandler(async (req, res) => {
        const leaderboard = await roomSvc.getBattleLeaderboard({
            roomKey: req.params.roomId,
            userId: req.user.id,
        })
        return res.status(200).json(new ApiResponse(200, leaderboard, "Leaderboard fetched"))
    })

    return {
        listRooms,
        createRoom,
        joinRoom,
        getRoomDetail,
        postMessage,
        syncTimer,
        submitBattleAnswer,
        getLeaderboard,
    }
}

const defaultCtrl = createRoomsController()
export const {
    listRooms,
    createRoom,
    joinRoom,
    getRoomDetail,
    postMessage,
    syncTimer,
    submitBattleAnswer,
    getLeaderboard,
} = defaultCtrl
