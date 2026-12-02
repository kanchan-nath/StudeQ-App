import crypto from "crypto"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { roomRepository } from "../repositories/batch4.repository.js"
import { ApiError } from "../utils/Async.js"

export const createRealtimeRoomService = ({
    repo = roomRepository,
    cache = defaultRedisAdapter,
} = {}) => {
    const assertMembership = (room, userId) => {
        const uid = Number(userId)
        const isMember = room.createdById === uid || (room.memberIds || []).includes(uid)
        if (!isMember) {
            throw new ApiError(403, "Join this room via invite code before viewing")
        }
    }

    const listMyRooms = (userId) => repo.listForUser(userId)

    const createRoom = async ({ userId, name, course = "Organic Chemistry II" }) => {
        const suffix = crypto.randomBytes(3).toString("hex").toUpperCase()
        const roomKey = `room-${suffix.toLowerCase()}`
        const inviteCode = `STQ-${suffix}`
        return repo.createRoom({
            roomKey,
            name,
            course,
            inviteCode,
            createdById: Number(userId),
            memberIds: [Number(userId)],
            messages: [
                {
                    sender: "System",
                    senderId: Number(userId),
                    text: `Room "${name}" created. Invite code: ${inviteCode}`,
                    timeLabel: "Just now",
                },
            ],
        })
    }

    const joinByInviteCode = async ({ userId, inviteCode }) => {
        const clean = String(inviteCode || "").trim().toUpperCase()
        const room = await repo.findByInviteCode(clean)
        if (!room) throw new ApiError(404, "Invalid room invite code")
        return repo.joinMember({ roomKey: room.roomKey, userId })
    }

    const getRoomDetail = async ({ roomKey, userId }) => {
        const room = await repo.findByRoomKey(roomKey)
        if (!room) throw new ApiError(404, "Study room not found")
        assertMembership(room, userId)
        const timerState = (await cache.getJson(`room:${roomKey}:timer`)) || {
            running: false,
            durationSec: 1500,
        }
        return { room, timerState }
    }

    const postMessage = async ({ roomKey, user, text }) => {
        await getRoomDetail({ roomKey, userId: user.id })
        return repo.appendMessage({
            roomKey,
            message: {
                sender: user.name || "Scholar",
                senderId: Number(user.id),
                text,
                timeLabel: "Just now",
            },
        })
    }

    const syncRoomTimer = async ({ roomKey, userId, running, durationSec = 1500 }) => {
        await getRoomDetail({ roomKey, userId })
        const next = { running: Boolean(running), durationSec: Number(durationSec), updatedAt: Date.now() }
        await cache.setJson(`room:${roomKey}:timer`, next, 14400)
        return next
    }

    const submitBattleAnswer = async ({ roomKey, user, isCorrect }) => {
        await getRoomDetail({ roomKey, userId: user.id })
        const key = `battle:${roomKey}:scores`
        const board = (await cache.getJson(key)) || {}
        const uid = String(user.id)
        const current = board[uid] || { userId: user.id, name: user.name || "Scholar", score: 0, streak: 0 }

        const nextStreak = isCorrect ? current.streak + 1 : 0
        const pointsDelta = isCorrect ? 120 + current.streak * 20 : 20
        const updatedEntry = {
            ...current,
            score: current.score + pointsDelta,
            streak: nextStreak,
        }
        board[uid] = updatedEntry
        await cache.setJson(key, board, 14400)

        const leaderboard = Object.values(board).sort((a, b) => b.score - a.score)
        return { entry: updatedEntry, leaderboard }
    }

    const getBattleLeaderboard = async ({ roomKey, userId }) => {
        await getRoomDetail({ roomKey, userId })
        const board = (await cache.getJson(`battle:${roomKey}:scores`)) || {}
        return Object.values(board).sort((a, b) => b.score - a.score)
    }

    return {
        listMyRooms,
        createRoom,
        joinByInviteCode,
        getRoomDetail,
        postMessage,
        syncRoomTimer,
        submitBattleAnswer,
        getBattleLeaderboard,
    }
}

const defaultRealtimeRoomService = createRealtimeRoomService()
export default defaultRealtimeRoomService
