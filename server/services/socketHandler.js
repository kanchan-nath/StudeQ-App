import defaultRealtimeRoomService from "./realtimeRoomService.js"
import logger from "../logger/index.js"

/**
 * Registers membership-verified Socket.IO study room, synced Pomodoro timer,
 * and live Quiz Battle handlers backed by Redis state.
 */
export const registerSocketHandlers = (
    io,
    userSocketMap,
    { roomSvc = defaultRealtimeRoomService } = {}
) => {
    io.on("connection", (socket) => {
        const userId = socket.data?.userId
        const userName = socket.data?.userName || `Scholar ${userId}`

        if (userId) {
            if (!userSocketMap.has(userId)) {
                userSocketMap.set(userId, new Set())
            }
            userSocketMap.get(userId).add(socket.id)
        }

        socket.on("join_room", async (data = {}) => {
            try {
                const roomKey = String(data.roomId || data.roomKey || "").trim()
                if (!roomKey) {
                    socket.emit("error", { message: "roomId is required" })
                    return
                }
                const detail = await roomSvc.getRoomDetail({ roomKey, userId })
                await socket.join(roomKey)
                socket.data.roomId = roomKey
                socket.emit("room_state", detail)
                socket.to(roomKey).emit("join_room_notice", { userId, roomId: roomKey })
            } catch (err) {
                socket.emit("error", { message: err.message || "Failed to join room" })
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
                })
                io.to(roomKey).emit("send_message", {
                    roomId: roomKey,
                    sender: userName,
                    senderId: userId,
                    text,
                    timeLabel: "Just now",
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
                    userId,
                    running: Boolean(data.running),
                    durationSec: Number(data.durationSec || 1500),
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
                    isCorrect: Boolean(data.isCorrect),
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
            const sockets = userSocketMap.get(userId)
            if (sockets) {
                sockets.delete(socket.id)
                if (sockets.size === 0) {
                    userSocketMap.delete(userId)
                }
            }
        })
    })
}
