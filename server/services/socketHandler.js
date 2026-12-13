import defaultRealtimeRoomService from "./realtimeRoomService.js"
import logger from "../logger/index.js"

/**
 * Registers membership-verified Socket.IO study room, multi-tab presence,
 * typing indicators, synced Pomodoro timer, and live Quiz Battle handlers.
 */
export const registerSocketHandlers = (
    io,
    userSocketMap,
    { roomSvc = defaultRealtimeRoomService } = {}
) => {
    // Map<roomKey, Map<userId, { count: number, name: string, status: string }>>
    const roomPresence = new Map()

    const getOnlinePresenceList = (roomKey) => {
        const users = roomPresence.get(roomKey)
        if (!users) return []
        return Array.from(users.entries()).map(([uid, info]) => ({
            userId: Number(uid),
            name: info.name,
            status: info.status || "Focused",
            online: true,
        }))
    }

    const addPresence = (roomKey, userId, userName, status = "Focused") => {
        if (!roomKey || !userId) return
        if (!roomPresence.has(roomKey)) roomPresence.set(roomKey, new Map())
        const map = roomPresence.get(roomKey)
        const uid = Number(userId)
        const prev = map.get(uid)
        map.set(uid, {
            count: (prev?.count || 0) + 1,
            name: userName || prev?.name || `Scholar ${uid}`,
            status: prev?.status || status,
        })
    }

    const removePresence = (roomKey, userId) => {
        if (!roomKey || !userId) return false
        const map = roomPresence.get(roomKey)
        if (!map) return false
        const uid = Number(userId)
        const prev = map.get(uid)
        if (!prev) return false
        if (prev.count <= 1) {
            map.delete(uid)
            if (map.size === 0) roomPresence.delete(roomKey)
            return true
        }
        map.set(uid, { ...prev, count: prev.count - 1 })
        return false
    }

    io.on("connection", (socket) => {
        const userId = socket.data?.userId
        const userName = socket.data?.userName || `Scholar ${userId}`
        socket.data.joinedRooms = new Set()

        if (userId) {
            const uid = Number(userId)
            if (!userSocketMap.has(uid)) {
                userSocketMap.set(uid, new Set())
            }
            userSocketMap.get(uid).add(socket.id)
        }

        const handleJoinRoom = async (data = {}) => {
            try {
                const roomKey = String(data.roomId || data.roomKey || "").trim()
                if (!roomKey) {
                    socket.emit("error", { message: "roomId is required" })
                    return
                }
                const detail = await roomSvc.getRoomDetail({ roomKey, userId })
                await socket.join(roomKey)
                socket.data.roomId = roomKey
                if (!socket.data.joinedRooms.has(roomKey)) {
                    socket.data.joinedRooms.add(roomKey)
                    addPresence(roomKey, userId, userName)
                }

                const onlinePeers = getOnlinePresenceList(roomKey)
                socket.emit("room_state", { ...detail, onlinePeers })
                io.to(roomKey).emit("room:presence", { roomId: roomKey, onlinePeers })
                socket.to(roomKey).emit("join_room_notice", { userId, userName, roomId: roomKey })
            } catch (err) {
                socket.emit("error", { message: err.message || "Failed to join room" })
            }
        }

        socket.on("join_room", handleJoinRoom)
        socket.on("room:join", handleJoinRoom)

        socket.on("room:rejoin", async (data = {}) => {
            try {
                const roomKey = String(data.roomId || data.roomKey || "").trim()
                if (!roomKey) return
                const detail = await roomSvc.getRoomDetail({ roomKey, userId })
                await socket.join(roomKey)
                socket.data.roomId = roomKey
                if (!socket.data.joinedRooms.has(roomKey)) {
                    socket.data.joinedRooms.add(roomKey)
                    addPresence(roomKey, userId, userName)
                }
                const onlinePeers = getOnlinePresenceList(roomKey)
                socket.emit("room_state", { ...detail, onlinePeers, rejoined: true })
                io.to(roomKey).emit("room:presence", { roomId: roomKey, onlinePeers })
            } catch (err) {
                socket.emit("error", { message: err.message || "Failed to rejoin room" })
            }
        })

        socket.on("room:leave", async (data = {}) => {
            const roomKey = String(data.roomId || data.roomKey || socket.data.roomId || "").trim()
            if (!roomKey) return
            await socket.leave(roomKey)
            if (socket.data.joinedRooms.has(roomKey)) {
                socket.data.joinedRooms.delete(roomKey)
                removePresence(roomKey, userId)
                io.to(roomKey).emit("room:presence", {
                    roomId: roomKey,
                    onlinePeers: getOnlinePresenceList(roomKey),
                })
            }
        })

        socket.on("room:typing", (data = {}) => {
            const roomKey = String(data.roomId || socket.data.roomId || "").trim()
            if (!roomKey || !socket.rooms.has(roomKey)) return
            socket.to(roomKey).emit("room:typing", {
                roomId: roomKey,
                userId: Number(userId),
                userName,
                isTyping: Boolean(data.isTyping),
            })
        })

        socket.on("room:presence_status", async (data = {}) => {
            try {
                const roomKey = String(data.roomId || socket.data.roomId || "").trim()
                const status = String(data.status || "Focused").trim().slice(0, 40)
                if (!roomKey || !socket.rooms.has(roomKey)) return
                const map = roomPresence.get(roomKey)
                if (map && map.has(Number(userId))) {
                    const prev = map.get(Number(userId))
                    map.set(Number(userId), { ...prev, status })
                }
                await roomSvc.updateMember?.({
                    roomKey,
                    actorId: userId,
                    targetUserId: userId,
                    status,
                })
                io.to(roomKey).emit("room:presence", {
                    roomId: roomKey,
                    onlinePeers: getOnlinePresenceList(roomKey),
                })
            } catch (err) {
                socket.emit("error", { message: err.message || "Presence update failed" })
            }
        })

        socket.on("send_message", async (data = {}) => {
            try {
                const roomKey = String(data.roomId || socket.data.roomId || "").trim()
                if (!roomKey || !socket.rooms.has(roomKey)) {
                    socket.emit("error", { message: "Join room before posting" })
                    return
                }
                const text = String(data.text || "").trim()
                if (!text) return
                await roomSvc.postMessage({
                    roomKey,
                    user: { id: userId, name: userName },
                    text,
                    clientMessageId: data.clientMessageId || "",
                    replyTo: data.replyTo || null,
                    mentions: data.mentions || [],
                })
            } catch (err) {
                socket.emit("error", { message: err.message || "Message failed" })
            }
        })

        socket.on("timer_sync", async (data = {}) => {
            try {
                const roomKey = String(data.roomId || socket.data.roomId || "").trim()
                if (!roomKey || !socket.rooms.has(roomKey)) {
                    socket.emit("error", { message: "Not in this room" })
                    return
                }
                const timerState = await roomSvc.syncRoomTimer({
                    roomKey,
                    user: { id: userId, name: userName },
                    userId,
                    running: Boolean(data.running),
                    durationSec: Number(data.durationSec || 1500),
                    remainingSec: data.remainingSec !== undefined ? Number(data.remainingSec) : undefined,
                    mode: data.mode || "focus",
                    presetLabel: data.presetLabel || "25/5 Pomodoro",
                    reset: Boolean(data.reset),
                })
                io.to(roomKey).emit("timer_sync", { roomId: roomKey, ...timerState })
            } catch (err) {
                socket.emit("error", { message: err.message || "Timer sync failed" })
            }
        })

        socket.on("battle_answer", async (data = {}) => {
            try {
                const roomKey = String(data.roomId || socket.data.roomId || "").trim()
                if (!roomKey || !socket.rooms.has(roomKey)) {
                    socket.emit("error", { message: "Not in this room" })
                    return
                }
                const out = await roomSvc.submitBattleAnswer({
                    roomKey,
                    user: { id: userId, name: userName },
                    questionId: data.questionId || "q",
                    isCorrect: Boolean(data.isCorrect),
                    battleId: data.battleId || "",
                    roundIndex: Number(data.roundIndex || 0),
                })
                io.to(roomKey).emit("battle_leaderboard", {
                    roomId: roomKey,
                    ...out,
                })
            } catch (err) {
                logger.error("Socket battle_answer failed:", err.message)
                socket.emit("error", { message: err.message || "Battle score failed" })
            }
        })

        socket.on("disconnect", () => {
            const uid = Number(userId)
            const sockets = userSocketMap.get(uid) || userSocketMap.get(userId)
            if (sockets) {
                sockets.delete(socket.id)
                if (sockets.size === 0) {
                    userSocketMap.delete(uid)
                    userSocketMap.delete(userId)
                }
            }
            for (const roomKey of socket.data.joinedRooms || []) {
                removePresence(roomKey, uid)
                io.to(roomKey).emit("room:presence", {
                    roomId: roomKey,
                    onlinePeers: getOnlinePresenceList(roomKey),
                })
            }
            socket.data.joinedRooms?.clear()
        })
    })
}
