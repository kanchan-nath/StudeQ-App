import crypto from "crypto"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { roomRepository } from "../repositories/batch4.repository.js"
import { Note } from "../models/note.model.js"
import { FlashcardDeck } from "../models/flashcard.model.js"
import { Quiz } from "../models/quiz.model.js"
import { RagDocument } from "../models/rag.model.js"
import { Notification } from "../models/notification.model.js"
import { sanitizeRoomText } from "../validators/batch4.validator.js"
import { ApiError } from "../utils/Async.js"

const RATE_LIMIT_WINDOW_MS = 10_000
const RATE_LIMIT_MAX_MESSAGES = 15
const EDIT_WINDOW_MS = 15 * 60 * 1000

const buildInitials = (name = "Scholar") => {
    const parts = String(name || "Scholar").trim().split(/\s+/).filter(Boolean)
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    return String(parts[0] || "ST").slice(0, 2).toUpperCase()
}

const buildMemberRecord = (user, role = "member") => {
    const uid = Number(user?.id ?? user)
    const name = sanitizeRoomText(user?.name || `Scholar #${uid}`) || `Scholar #${uid}`
    return {
        userId: uid,
        name,
        initials: buildInitials(name),
        role,
        streak: Number(user?.streak || 0),
        status: "Focused",
        muted: false,
        joinedAt: new Date(),
    }
}

const normalizeRoomMembers = (room) => {
    if (!room) return room
    const hostId = Number(room.hostId || room.createdById)
    const existingMembers = Array.isArray(room.members) ? room.members : []
    const byId = new Map()
    for (const m of existingMembers) {
        const uid = Number(m.userId)
        byId.set(uid, {
            ...m,
            userId: uid,
            role: uid === hostId ? "host" : m.role || "member",
            initials: m.initials || buildInitials(m.name),
            status: m.status || "Focused",
            muted: Boolean(m.muted),
            joinedAt: m.joinedAt || room.createdAt || new Date(),
        })
    }
    const allIds = Array.from(new Set([hostId, ...(room.memberIds || []).map(Number)]))
    for (const uid of allIds) {
        if (!byId.has(uid)) {
            byId.set(uid, {
                userId: uid,
                name: uid === hostId ? "Room Host" : `Scholar #${uid}`,
                initials: uid === hostId ? "RH" : `S${String(uid).slice(-1)}`,
                role: uid === hostId ? "host" : "member",
                streak: 0,
                status: "Focused",
                muted: false,
                joinedAt: room.createdAt || new Date(),
            })
        }
    }
    return {
        ...room,
        hostId,
        visibility: room.visibility || "private",
        isLocked: Boolean(room.isLocked),
        maxCapacity: Number(room.maxCapacity || 25),
        description: room.description || "",
        memberIds: allIds,
        members: Array.from(byId.values()),
        bannedUserIds: Array.isArray(room.bannedUserIds) ? room.bannedUserIds.map(Number) : [],
        goals: Array.isArray(room.goals) ? room.goals : [],
        sharedAssets: Array.isArray(room.sharedAssets) ? room.sharedAssets : [],
        messages: Array.isArray(room.messages) ? room.messages : [],
    }
}

const defaultAssetLoaders = {
    note: async (assetId, ownerId) => {
        const query = ownerId ? { _id: assetId, userId: Number(ownerId) } : { _id: assetId }
        return Note.findOne(query).lean()
    },
    deck: async (assetId, ownerId) => {
        const query = ownerId ? { _id: assetId, userId: Number(ownerId) } : { _id: assetId }
        return FlashcardDeck.findOne(query).lean()
    },
    quiz: async (assetId, ownerId) => {
        const query = ownerId ? { _id: assetId, userId: Number(ownerId) } : { _id: assetId }
        return Quiz.findOne(query).lean()
    },
    rag: async (assetId, ownerId) => {
        const query = ownerId ? { _id: assetId, userId: Number(ownerId) } : { _id: assetId }
        return RagDocument.findOne(query).lean()
    },
}

const defaultNotificationCreator = async ({ userId, type, title, message, link, meta }) => {
    try {
        return await Notification.create({ userId: Number(userId), type, title, message, link, meta })
    } catch {
        return null
    }
}

export const createRealtimeRoomService = ({
    repo = roomRepository,
    cache = defaultRedisAdapter,
    assetLoaders = defaultAssetLoaders,
    createNotification = defaultNotificationCreator,
    getIO = null,
    getUserSocketMap = null,
} = {}) => {
    const rateBucket = new Map()

    const emitToRoom = (roomKey, event, payload) => {
        try {
            const io = typeof getIO === "function" ? getIO() : null
            if (io && roomKey) {
                io.to(roomKey).emit(event, payload)
            }
        } catch {
            // non-fatal socket broadcast failure
        }
    }

    const emitToUser = (userId, event, payload) => {
        try {
            const io = typeof getIO === "function" ? getIO() : null
            const userSocketMap = typeof getUserSocketMap === "function" ? getUserSocketMap() : null
            if (!io || !userSocketMap) return
            const sockets = userSocketMap.get(Number(userId)) || userSocketMap.get(String(userId))
            if (!sockets) return
            for (const sid of sockets) {
                io.to(sid).emit(event, payload)
            }
        } catch {
            // non-fatal
        }
    }

    const checkRateLimit = (roomKey, userId) => {
        const key = `${roomKey}:${userId}`
        const now = Date.now()
        const timestamps = (rateBucket.get(key) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS)
        if (timestamps.length >= RATE_LIMIT_MAX_MESSAGES) {
            throw new ApiError(429, "Slow down — you are sending messages too quickly.")
        }
        timestamps.push(now)
        rateBucket.set(key, timestamps)
    }

    const getMemberRole = (room, userId) => {
        const uid = Number(userId)
        if (Number(room.hostId || room.createdById) === uid) return "host"
        const member = (room.members || []).find((m) => Number(m.userId) === uid)
        if (member) return member.role || "member"
        if ((room.memberIds || []).map(Number).includes(uid)) return "member"
        return null
    }

    const assertMembership = (room, userId) => {
        const uid = Number(userId)
        if ((room.bannedUserIds || []).map(Number).includes(uid)) {
            throw new ApiError(403, "You have been removed from this study room")
        }
        const role = getMemberRole(room, uid)
        if (!role) {
            throw new ApiError(403, "Join this room via invite code before viewing")
        }
        return role
    }

    const assertHost = (room, userId) => {
        const role = assertMembership(room, userId)
        if (role !== "host") {
            throw new ApiError(403, "Only the room host can perform this action")
        }
    }

    const assertModeratorOrHost = (room, userId) => {
        const role = assertMembership(room, userId)
        if (role !== "host" && role !== "moderator") {
            throw new ApiError(403, "Host or moderator privileges required")
        }
        return role
    }

    const computeEffectiveTimer = (timerState) => {
        const now = Date.now()
        const base = timerState || {
            running: false,
            durationSec: 1500,
            remainingSec: 1500,
            mode: "focus",
            presetLabel: "25/5 Pomodoro",
            endsAt: null,
        }
        if (base.running && base.endsAt) {
            const left = Math.max(0, Math.ceil((Number(base.endsAt) - now) / 1000))
            if (left === 0) {
                return { ...base, running: false, remainingSec: 0, endsAt: null, serverNow: now }
            }
            return { ...base, remainingSec: left, serverNow: now }
        }
        return {
            ...base,
            remainingSec: Number(base.remainingSec ?? base.durationSec ?? 1500),
            serverNow: now,
        }
    }

    const listMyRooms = async (userId) => {
        const rooms = await repo.listForUser(userId)
        return (rooms || []).map(normalizeRoomMembers)
    }

    const discoverPublicRooms = async ({ search = "", course = "", userId = null } = {}) => {
        const rooms = (await repo.listPublicRooms?.({ search, course })) || []
        const uid = userId ? Number(userId) : null
        return rooms.map((raw) => {
            const room = normalizeRoomMembers(raw)
            const isMember = uid ? room.memberIds.includes(uid) : false
            const host = room.members.find((m) => m.userId === room.hostId)
            return {
                roomKey: room.roomKey,
                name: room.name,
                course: room.course,
                description: room.description,
                visibility: room.visibility,
                isLocked: room.isLocked,
                memberCount: room.memberIds.length,
                maxCapacity: room.maxCapacity,
                isFull: room.memberIds.length >= room.maxCapacity,
                hostName: host?.name || "Room Host",
                isMember,
                inviteCode: isMember ? room.inviteCode : undefined,
                updatedAt: room.updatedAt,
            }
        })
    }

    const getInvitePreview = async ({ inviteCode, userId = null }) => {
        const clean = String(inviteCode || "").trim().toUpperCase()
        if (!clean) throw new ApiError(400, "Invite code is required")
        const raw = await repo.findByInviteCode(clean)
        if (!raw) throw new ApiError(404, "Invalid or expired room invite code")
        const room = normalizeRoomMembers(raw)
        const uid = userId ? Number(userId) : null
        const host = room.members.find((m) => m.userId === room.hostId)
        return {
            roomKey: room.roomKey,
            inviteCode: room.inviteCode,
            name: room.name,
            course: room.course,
            description: room.description,
            visibility: room.visibility,
            isLocked: room.isLocked,
            memberCount: room.memberIds.length,
            maxCapacity: room.maxCapacity,
            isFull: room.memberIds.length >= room.maxCapacity,
            isBanned: uid ? room.bannedUserIds.includes(uid) : false,
            isMember: uid ? room.memberIds.includes(uid) : false,
            hostName: host?.name || "Room Host",
        }
    }

    const createRoom = async ({
        user,
        userId,
        name,
        course = "General",
        description = "",
        visibility = "private",
        maxCapacity = 25,
        isLocked = false,
    }) => {
        const uid = Number(user?.id ?? userId)
        const cleanName = sanitizeRoomText(name)
        if (cleanName.length < 2) {
            throw new ApiError(400, "Room name must be at least 2 characters")
        }
        const cleanCourse = sanitizeRoomText(course) || "General"
        const cleanDesc = sanitizeRoomText(description)
        const suffix = crypto.randomBytes(3).toString("hex").toUpperCase()
        const roomKey = `room-${suffix.toLowerCase()}`
        const inviteCode = `STQ-${suffix}`
        const hostMember = buildMemberRecord(user || { id: uid, name: `Scholar #${uid}` }, "host")

        const created = await repo.createRoom({
            roomKey,
            name: cleanName,
            course: cleanCourse,
            description: cleanDesc,
            inviteCode,
            visibility: visibility === "public" ? "public" : "private",
            isLocked: Boolean(isLocked),
            maxCapacity: Math.max(2, Math.min(100, Number(maxCapacity || 25))),
            hostId: uid,
            createdById: uid,
            memberIds: [uid],
            members: [hostMember],
            bannedUserIds: [],
            goals: [],
            sharedAssets: [],
            messages: [
                {
                    id: `sys-${Date.now()}`,
                    sender: "System",
                    senderId: uid,
                    type: "system",
                    text: `Room "${cleanName}" created. Invite code: ${inviteCode}`,
                    timeLabel: "Just now",
                },
            ],
            timerState: {
                running: false,
                durationSec: 1500,
                remainingSec: 1500,
                mode: "focus",
                presetLabel: "25/5 Pomodoro",
                endsAt: null,
                updatedByName: hostMember.name,
                updatedAt: Date.now(),
            },
        })
        return normalizeRoomMembers(created?.toObject ? created.toObject() : created)
    }

    const joinRoomInternal = async ({ rawRoom, user, userId }) => {
        const room = normalizeRoomMembers(rawRoom)
        const uid = Number(user?.id ?? userId)

        if (room.bannedUserIds.includes(uid)) {
            throw new ApiError(403, "You are banned from joining this study room")
        }
        if (room.memberIds.includes(uid)) {
            return room
        }
        if (room.isLocked) {
            throw new ApiError(423, "This study room is currently locked by the host")
        }
        if (room.memberIds.length >= room.maxCapacity) {
            throw new ApiError(409, `Study room is full (${room.maxCapacity}/${room.maxCapacity} members)`)
        }

        const memberDoc = buildMemberRecord(user || { id: uid, name: `Scholar #${uid}` }, "member")
        const joinedRaw = await repo.joinMember({
            roomKey: room.roomKey,
            userId: uid,
            memberDoc,
        })
        if (!joinedRaw) {
            throw new ApiError(409, "Unable to join room — it may be full or locked")
        }

        const joinedWithMsg = await repo.appendMessage({
            roomKey: room.roomKey,
            message: {
                id: `sys-join-${Date.now()}`,
                sender: "System",
                senderId: uid,
                type: "system",
                text: `${memberDoc.name} joined the study room.`,
                timeLabel: "Just now",
            },
        })

        const normalized = normalizeRoomMembers(joinedWithMsg || joinedRaw)
        emitToRoom(room.roomKey, "room:updated", { room: normalized })
        return normalized
    }

    const joinByInviteCode = async ({ user, userId, inviteCode }) => {
        const clean = String(inviteCode || "").trim().toUpperCase()
        if (!clean) throw new ApiError(400, "inviteCode is required")
        const rawRoom = await repo.findByInviteCode(clean)
        if (!rawRoom) throw new ApiError(404, "Invalid room invite code")
        return joinRoomInternal({ rawRoom, user, userId })
    }

    const joinPublicRoom = async ({ user, userId, roomKey }) => {
        const rawRoom = await repo.findByRoomKey(roomKey)
        if (!rawRoom) throw new ApiError(404, "Study room not found")
        if ((rawRoom.visibility || "private") !== "public") {
            throw new ApiError(403, "This room is private. Join using an invite code or link.")
        }
        return joinRoomInternal({ rawRoom, user, userId })
    }

    const getRoomDetail = async ({ roomKey, userId }) => {
        const rawRoom = await repo.findByRoomKey(roomKey)
        if (!rawRoom) throw new ApiError(404, "Study room not found")
        const room = normalizeRoomMembers(rawRoom)
        assertMembership(room, userId)
        const cachedTimer = await cache.getJson(`room:${roomKey}:timer`)
        const timerState = computeEffectiveTimer(cachedTimer || room.timerState)
        const board = (await cache.getJson(`battle:${roomKey}:scores`)) || {}
        const leaderboard = Object.values(board).sort((a, b) => b.score - a.score)
        return { room, timerState, leaderboard }
    }

    const updateRoomSettings = async ({ roomKey, userId, patch = {} }) => {
        const { room } = await getRoomDetail({ roomKey, userId })
        assertModeratorOrHost(room, userId)

        const $set = {}
        if (patch.name !== undefined) {
            const cleanName = sanitizeRoomText(patch.name)
            if (cleanName.length < 2) throw new ApiError(400, "Room name too short")
            $set.name = cleanName
        }
        if (patch.course !== undefined) $set.course = sanitizeRoomText(patch.course) || "General"
        if (patch.description !== undefined) $set.description = sanitizeRoomText(patch.description)
        if (patch.visibility !== undefined) $set.visibility = patch.visibility === "public" ? "public" : "private"
        if (patch.isLocked !== undefined) $set.isLocked = Boolean(patch.isLocked)
        if (patch.maxCapacity !== undefined) {
            const cap = Math.max(2, Math.min(100, Number(patch.maxCapacity)))
            if (cap < room.memberIds.length) {
                throw new ApiError(400, `Capacity cannot be lower than current member count (${room.memberIds.length})`)
            }
            $set.maxCapacity = cap
        }

        const updatedRaw = await repo.updateRoom({ roomKey, updates: { $set } })
        const updated = normalizeRoomMembers(updatedRaw)
        emitToRoom(roomKey, "room:updated", { room: updated })
        return updated
    }

    const regenerateInviteCode = async ({ roomKey, userId }) => {
        const { room } = await getRoomDetail({ roomKey, userId })
        assertModeratorOrHost(room, userId)
        const suffix = crypto.randomBytes(3).toString("hex").toUpperCase()
        const newCode = `STQ-${suffix}`
        const updatedRaw = await repo.updateRoom({
            roomKey,
            updates: {
                $set: { inviteCode: newCode },
                $push: {
                    messages: {
                        id: `sys-code-${Date.now()}`,
                        sender: "System",
                        senderId: Number(userId),
                        type: "system",
                        text: `Invite code rotated. Previous links are no longer valid.`,
                        timeLabel: "Just now",
                    },
                },
            },
        })
        const updated = normalizeRoomMembers(updatedRaw)
        emitToRoom(roomKey, "room:updated", { room: updated })
        return updated
    }

    const deleteRoom = async ({ roomKey, userId }) => {
        const { room } = await getRoomDetail({ roomKey, userId })
        assertHost(room, userId)
        await repo.deleteRoom(roomKey)
        emitToRoom(roomKey, "room:deleted", {
            roomKey,
            name: room.name,
            message: `Study room "${room.name}" was closed by the host.`,
        })
        return { deleted: true, roomKey }
    }

    const leaveRoom = async ({ roomKey, user, userId }) => {
        const { room } = await getRoomDetail({ roomKey, userId: user?.id ?? userId })
        const uid = Number(user?.id ?? userId)
        const leavingMember = room.members.find((m) => m.userId === uid)
        const remainingMembers = room.members.filter((m) => m.userId !== uid)
        const remainingIds = room.memberIds.filter((id) => id !== uid)

        if (remainingIds.length === 0) {
            await repo.deleteRoom(roomKey)
            emitToRoom(roomKey, "room:deleted", {
                roomKey,
                name: room.name,
                message: `Study room "${room.name}" closed because all members left.`,
            })
            return { deleted: true, roomKey }
        }

        let nextHostId = room.hostId
        let promotedMember = null
        let updatedMembers = remainingMembers

        if (room.hostId === uid) {
            const sorted = [...remainingMembers].sort((a, b) => {
                const rankA = a.role === "moderator" ? 0 : 1
                const rankB = b.role === "moderator" ? 0 : 1
                if (rankA !== rankB) return rankA - rankB
                return new Date(a.joinedAt || 0).getTime() - new Date(b.joinedAt || 0).getTime()
            })
            promotedMember = sorted[0]
            nextHostId = promotedMember.userId
            updatedMembers = remainingMembers.map((m) =>
                m.userId === nextHostId ? { ...m, role: "host" } : m
            )
        }

        const sysText = promotedMember
            ? `${leavingMember?.name || "The host"} left the room. ${promotedMember.name} was automatically promoted to Host.`
            : `${leavingMember?.name || "A member"} left the study room.`

        const updatedRaw = await repo.updateRoom({
            roomKey,
            updates: {
                $set: {
                    hostId: nextHostId,
                    memberIds: remainingIds,
                    members: updatedMembers,
                },
                $push: {
                    messages: {
                        id: `sys-leave-${Date.now()}`,
                        sender: "System",
                        senderId: uid,
                        type: "system",
                        text: sysText,
                        timeLabel: "Just now",
                    },
                },
            },
        })
        const updated = normalizeRoomMembers(updatedRaw)
        if (promotedMember) {
            emitToRoom(roomKey, "room:host_changed", {
                roomKey,
                newHostId: nextHostId,
                newHostName: promotedMember.name,
            })
        }
        emitToRoom(roomKey, "room:updated", { room: updated })
        return { deleted: false, room: updated, promotedHostId: promotedMember ? nextHostId : null }
    }

    const updateMember = async ({ roomKey, actorId, targetUserId, role, muted, status }) => {
        const { room } = await getRoomDetail({ roomKey, userId: actorId })
        const actorUid = Number(actorId)
        const targetUid = Number(targetUserId)

        const target = room.members.find((m) => m.userId === targetUid)
        if (!target) throw new ApiError(404, "Member not found in this room")

        if (role !== undefined) {
            assertHost(room, actorUid)
            if (targetUid === room.hostId) {
                throw new ApiError(400, "Cannot change the host's own role")
            }
        }
        if (muted !== undefined) {
            const actorRole = assertModeratorOrHost(room, actorUid)
            if (targetUid === room.hostId) {
                throw new ApiError(403, "Cannot mute the room host")
            }
            if (actorRole === "moderator" && target.role === "moderator") {
                throw new ApiError(403, "Moderators cannot mute other moderators")
            }
        }
        if (status !== undefined && actorUid !== targetUid) {
            assertModeratorOrHost(room, actorUid)
        }

        const nextMembers = room.members.map((m) => {
            if (m.userId !== targetUid) return m
            return {
                ...m,
                ...(role !== undefined ? { role } : {}),
                ...(muted !== undefined ? { muted: Boolean(muted) } : {}),
                ...(status !== undefined ? { status: sanitizeRoomText(status) || "Focused" } : {}),
            }
        })

        const updatedRaw = await repo.updateRoom({
            roomKey,
            updates: { $set: { members: nextMembers } },
        })
        const updated = normalizeRoomMembers(updatedRaw)
        emitToRoom(roomKey, "room:updated", { room: updated })
        return updated
    }

    const kickOrBanMember = async ({ roomKey, actorId, targetUserId, ban = false }) => {
        const { room } = await getRoomDetail({ roomKey, userId: actorId })
        const actorRole = assertModeratorOrHost(room, actorId)
        const targetUid = Number(targetUserId)

        if (targetUid === room.hostId) {
            throw new ApiError(403, "Cannot kick or ban the room host")
        }
        const target = room.members.find((m) => m.userId === targetUid)
        if (!target) throw new ApiError(404, "Member not found in this room")
        if (actorRole === "moderator" && target.role === "moderator") {
            throw new ApiError(403, "Moderators cannot remove other moderators")
        }

        const nextMemberIds = room.memberIds.filter((id) => id !== targetUid)
        const nextMembers = room.members.filter((m) => m.userId !== targetUid)
        const nextBanned = ban
            ? Array.from(new Set([...room.bannedUserIds, targetUid]))
            : room.bannedUserIds

        const updatedRaw = await repo.updateRoom({
            roomKey,
            updates: {
                $set: {
                    memberIds: nextMemberIds,
                    members: nextMembers,
                    bannedUserIds: nextBanned,
                },
                $push: {
                    messages: {
                        id: `sys-kick-${Date.now()}`,
                        sender: "System",
                        senderId: Number(actorId),
                        type: "system",
                        text: `${target.name} was ${ban ? "banned from" : "removed from"} the study room.`,
                        timeLabel: "Just now",
                    },
                },
            },
        })
        const updated = normalizeRoomMembers(updatedRaw)
        emitToUser(targetUid, "room:kicked", {
            roomKey,
            name: room.name,
            banned: Boolean(ban),
            message: `You were ${ban ? "banned" : "removed"} from "${room.name}".`,
        })
        emitToRoom(roomKey, "room:updated", { room: updated })
        return updated
    }

    const postMessage = async ({
        roomKey,
        user,
        text,
        clientMessageId = "",
        replyTo = null,
        mentions = [],
    }) => {
        const { room } = await getRoomDetail({ roomKey, userId: user.id })
        const uid = Number(user.id)
        const member = room.members.find((m) => m.userId === uid)
        if (member?.muted) {
            throw new ApiError(403, "You are currently muted in this study room")
        }

        const cleanText = sanitizeRoomText(text)
        if (!cleanText) {
            throw new ApiError(400, "Message text cannot be empty")
        }

        if (clientMessageId) {
            const existing = room.messages.find((m) => m.clientMessageId === clientMessageId)
            if (existing) {
                return room
            }
        }

        checkRateLimit(roomKey, uid)

        const extractedMentions = Array.from(
            new Set([
                ...(Array.isArray(mentions) ? mentions : []),
                ...Array.from(cleanText.matchAll(/@([A-Za-z0-9_.-]{2,32})/g)).map((m) => m[1]),
            ])
        )

        const message = {
            id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            clientMessageId: String(clientMessageId || ""),
            sender: sanitizeRoomText(user.name || member?.name || "Scholar") || "Scholar",
            senderId: uid,
            type: "chat",
            text: cleanText,
            replyTo: replyTo?.id
                ? {
                      id: String(replyTo.id),
                      sender: sanitizeRoomText(replyTo.sender || ""),
                      text: sanitizeRoomText(replyTo.text || "").slice(0, 180),
                  }
                : undefined,
            mentions: extractedMentions,
            reactions: [],
            pinned: false,
            deleted: false,
            timeLabel: "Just now",
        }

        const updatedRaw = await repo.appendMessage({ roomKey, message })
        const updated = normalizeRoomMembers(updatedRaw)

        emitToRoom(roomKey, "room:message", { roomId: roomKey, message })
        emitToRoom(roomKey, "send_message", { roomId: roomKey, ...message })

        // Notify mentioned room members
        if (extractedMentions.length > 0) {
            for (const target of room.members) {
                if (target.userId === uid) continue
                const firstName = target.name.split(/\s+/)[0]?.toLowerCase()
                const fullSlug = target.name.replace(/\s+/g, "").toLowerCase()
                const matched = extractedMentions.some((m) => {
                    const low = m.toLowerCase()
                    return low === firstName || low === fullSlug || low === "everyone"
                })
                if (matched) {
                    const notif = await createNotification({
                        userId: target.userId,
                        type: "room_mention",
                        title: `${message.sender} mentioned you in ${room.name}`,
                        message: cleanText.slice(0, 140),
                        link: `/rooms/${roomKey}`,
                        meta: { roomKey, messageId: message.id },
                    })
                    if (notif) emitToUser(target.userId, "notification:new", notif)
                }
            }
        }

        return updated
    }

    const editMessage = async ({ roomKey, userId, messageId, text }) => {
        const { room } = await getRoomDetail({ roomKey, userId })
        const uid = Number(userId)
        const cleanText = sanitizeRoomText(text)
        if (!cleanText) throw new ApiError(400, "Updated message cannot be empty")

        const target = room.messages.find((m) => String(m.id || m._id) === String(messageId))
        if (!target) throw new ApiError(404, "Message not found")
        if (Number(target.senderId) !== uid) {
            throw new ApiError(403, "You can only edit your own messages")
        }
        if (target.deleted) throw new ApiError(400, "Cannot edit a deleted message")
        const createdMs = target.createdAt ? new Date(target.createdAt).getTime() : Date.now()
        if (Date.now() - createdMs > EDIT_WINDOW_MS) {
            throw new ApiError(400, "Messages can only be edited within 15 minutes")
        }

        const nextMessages = room.messages.map((m) =>
            String(m.id || m._id) === String(messageId)
                ? { ...m, text: cleanText, editedAt: new Date() }
                : m
        )
        const updatedRaw = await repo.updateRoom({ roomKey, updates: { $set: { messages: nextMessages } } })
        const updated = normalizeRoomMembers(updatedRaw)
        emitToRoom(roomKey, "room:updated", { room: updated })
        return updated
    }

    const deleteMessage = async ({ roomKey, userId, messageId }) => {
        const { room } = await getRoomDetail({ roomKey, userId })
        const uid = Number(userId)
        const role = getMemberRole(room, uid)
        const target = room.messages.find((m) => String(m.id || m._id) === String(messageId))
        if (!target) throw new ApiError(404, "Message not found")
        if (Number(target.senderId) !== uid && role !== "host" && role !== "moderator") {
            throw new ApiError(403, "Only the author or room moderators can delete this message")
        }

        const nextMessages = room.messages.map((m) =>
            String(m.id || m._id) === String(messageId)
                ? { ...m, text: "This message was deleted", deleted: true, pinned: false }
                : m
        )
        const updatedRaw = await repo.updateRoom({ roomKey, updates: { $set: { messages: nextMessages } } })
        const updated = normalizeRoomMembers(updatedRaw)
        emitToRoom(roomKey, "room:updated", { room: updated })
        return updated
    }

    const toggleReaction = async ({ roomKey, userId, messageId, emoji }) => {
        const { room } = await getRoomDetail({ roomKey, userId })
        const uid = Number(userId)
        const cleanEmoji = String(emoji || "").trim().slice(0, 16)
        if (!cleanEmoji) throw new ApiError(400, "Emoji required")

        const target = room.messages.find((m) => String(m.id || m._id) === String(messageId))
        if (!target) throw new ApiError(404, "Message not found")

        const nextMessages = room.messages.map((m) => {
            if (String(m.id || m._id) !== String(messageId)) return m
            const reactions = Array.isArray(m.reactions) ? [...m.reactions] : []
            const idx = reactions.findIndex((r) => r.emoji === cleanEmoji)
            if (idx === -1) {
                reactions.push({ emoji: cleanEmoji, userIds: [uid] })
            } else {
                const currentIds = (reactions[idx].userIds || []).map(Number)
                const exists = currentIds.includes(uid)
                const nextIds = exists ? currentIds.filter((id) => id !== uid) : [...currentIds, uid]
                if (nextIds.length === 0) {
                    reactions.splice(idx, 1)
                } else {
                    reactions[idx] = { emoji: cleanEmoji, userIds: nextIds }
                }
            }
            return { ...m, reactions }
        })

        const updatedRaw = await repo.updateRoom({ roomKey, updates: { $set: { messages: nextMessages } } })
        const updated = normalizeRoomMembers(updatedRaw)
        emitToRoom(roomKey, "room:updated", { room: updated })
        return updated
    }

    const togglePinMessage = async ({ roomKey, userId, messageId }) => {
        const { room } = await getRoomDetail({ roomKey, userId })
        assertModeratorOrHost(room, userId)
        const target = room.messages.find((m) => String(m.id || m._id) === String(messageId))
        if (!target) throw new ApiError(404, "Message not found")

        const nextMessages = room.messages.map((m) =>
            String(m.id || m._id) === String(messageId) ? { ...m, pinned: !m.pinned } : m
        )
        const updatedRaw = await repo.updateRoom({ roomKey, updates: { $set: { messages: nextMessages } } })
        const updated = normalizeRoomMembers(updatedRaw)
        emitToRoom(roomKey, "room:updated", { room: updated })
        return updated
    }

    // --- Collaborative Study Goals ---
    const addGoal = async ({ roomKey, user, title }) => {
        const { room } = await getRoomDetail({ roomKey, userId: user.id })
        const cleanTitle = sanitizeRoomText(title)
        if (cleanTitle.length < 2) throw new ApiError(400, "Goal title is required")

        const goal = {
            id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: cleanTitle,
            done: false,
            createdById: Number(user.id),
            createdByName: sanitizeRoomText(user.name || "Member"),
            completedByName: "",
            updatedAt: new Date(),
        }
        const updatedRaw = await repo.updateRoom({
            roomKey,
            updates: { $set: { goals: [...room.goals, goal] } },
        })
        const updated = normalizeRoomMembers(updatedRaw)
        emitToRoom(roomKey, "room:updated", { room: updated })
        return updated
    }

    const updateGoal = async ({ roomKey, user, goalId, title, done }) => {
        const { room } = await getRoomDetail({ roomKey, userId: user.id })
        const exists = room.goals.some((g) => g.id === goalId)
        if (!exists) throw new ApiError(404, "Study goal not found")

        const nextGoals = room.goals.map((g) => {
            if (g.id !== goalId) return g
            const nextDone = done !== undefined ? Boolean(done) : !g.done
            return {
                ...g,
                ...(title !== undefined ? { title: sanitizeRoomText(title) || g.title } : {}),
                done: nextDone,
                completedByName: nextDone ? sanitizeRoomText(user.name || "Member") : "",
                updatedAt: new Date(),
            }
        })
        const updatedRaw = await repo.updateRoom({
            roomKey,
            updates: { $set: { goals: nextGoals } },
        })
        const updated = normalizeRoomMembers(updatedRaw)
        emitToRoom(roomKey, "room:updated", { room: updated })
        return updated
    }

    const deleteGoal = async ({ roomKey, userId, goalId }) => {
        const { room } = await getRoomDetail({ roomKey, userId })
        const nextGoals = room.goals.filter((g) => g.id !== goalId)
        const updatedRaw = await repo.updateRoom({
            roomKey,
            updates: { $set: { goals: nextGoals } },
        })
        const updated = normalizeRoomMembers(updatedRaw)
        emitToRoom(roomKey, "room:updated", { room: updated })
        return updated
    }

    // --- Live Read-Only Shared StudeQ Assets ---
    const shareAsset = async ({ roomKey, user, assetType, assetId, title = "", course = "" }) => {
        const { room } = await getRoomDetail({ roomKey, userId: user.id })
        const loader = assetLoaders[assetType]
        if (!loader) throw new ApiError(400, "Unsupported asset type")

        const ownedDoc = await loader(assetId, user.id)
        if (!ownedDoc) {
            throw new ApiError(404, "Asset not found or you do not own this resource")
        }

        const alreadyShared = room.sharedAssets.find(
            (a) => a.assetType === assetType && String(a.assetId) === String(assetId)
        )
        if (alreadyShared) return room

        const resolvedTitle = sanitizeRoomText(title || ownedDoc.title || `Shared ${assetType}`)
        const resolvedCourse = sanitizeRoomText(course || ownedDoc.course || room.course || "General")
        const sharerName = sanitizeRoomText(user.name || "Member")

        const assetRecord = {
            id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            assetType,
            assetId: String(assetId),
            title: resolvedTitle,
            course: resolvedCourse,
            sharedById: Number(user.id),
            sharedByName: sharerName,
            sharedAt: new Date(),
        }

        const assetMessage = {
            id: `msg-asset-${Date.now()}`,
            sender: sharerName,
            senderId: Number(user.id),
            type: "asset",
            text: `Shared a live read-only ${assetType.toUpperCase()}: "${resolvedTitle}"`,
            assetRef: {
                assetType,
                assetId: String(assetId),
                title: resolvedTitle,
                course: resolvedCourse,
            },
            timeLabel: "Just now",
        }

        const updatedRaw = await repo.updateRoom({
            roomKey,
            updates: {
                $set: { sharedAssets: [assetRecord, ...room.sharedAssets] },
                $push: { messages: assetMessage },
            },
        })
        const updated = normalizeRoomMembers(updatedRaw)
        emitToRoom(roomKey, "room:updated", { room: updated })
        emitToRoom(roomKey, "room:message", { roomId: roomKey, message: assetMessage })
        return updated
    }

    const revokeSharedAsset = async ({ roomKey, userId, sharedAssetId }) => {
        const { room } = await getRoomDetail({ roomKey, userId })
        const uid = Number(userId)
        const role = getMemberRole(room, uid)
        const target = room.sharedAssets.find((a) => a.id === sharedAssetId)
        if (!target) throw new ApiError(404, "Shared asset not found")

        if (Number(target.sharedById) !== uid && role !== "host" && role !== "moderator") {
            throw new ApiError(403, "Only the asset owner or room host/moderator can revoke sharing")
        }

        const nextAssets = room.sharedAssets.filter((a) => a.id !== sharedAssetId)
        const updatedRaw = await repo.updateRoom({
            roomKey,
            updates: { $set: { sharedAssets: nextAssets } },
        })
        const updated = normalizeRoomMembers(updatedRaw)
        emitToRoom(roomKey, "room:updated", { room: updated })
        return updated
    }

    const getSharedAssetContent = async ({ roomKey, userId, sharedAssetId }) => {
        const { room } = await getRoomDetail({ roomKey, userId })
        const shared = room.sharedAssets.find((a) => a.id === sharedAssetId)
        if (!shared) {
            throw new ApiError(404, "This shared asset is no longer available in this room")
        }
        const loader = assetLoaders[shared.assetType]
        const content = loader ? await loader(shared.assetId, null) : null
        if (!content) {
            throw new ApiError(404, "The original StudeQ resource was deleted by its owner")
        }
        return { sharedAsset: shared, content, readOnly: true }
    }

    // --- Collaborative Focus Timer (Drift-Free Server Anchor) ---
    const syncRoomTimer = async ({
        roomKey,
        user,
        userId,
        running,
        durationSec = 1500,
        remainingSec,
        mode = "focus",
        presetLabel = "25/5 Pomodoro",
        reset = false,
    }) => {
        const uid = Number(user?.id ?? userId)
        await getRoomDetail({ roomKey, userId: uid })
        const now = Date.now()
        const safeDuration = Math.max(60, Math.min(7200, Number(durationSec || 1500)))
        const safeRemaining = reset
            ? safeDuration
            : Math.max(0, Math.min(safeDuration, Number(remainingSec ?? safeDuration)))
        const isRunning = reset ? false : Boolean(running)
        const endsAt = isRunning ? now + safeRemaining * 1000 : null

        const next = {
            running: isRunning,
            durationSec: safeDuration,
            remainingSec: safeRemaining,
            mode: ["focus", "short_break", "long_break"].includes(mode) ? mode : "focus",
            presetLabel: sanitizeRoomText(presetLabel) || "25/5 Pomodoro",
            endsAt,
            updatedByName: sanitizeRoomText(user?.name || "Member"),
            updatedAt: now,
            serverNow: now,
        }

        await cache.setJson(`room:${roomKey}:timer`, next, 14400)
        await repo.updateRoom?.({ roomKey, updates: { $set: { timerState: next } } })
        emitToRoom(roomKey, "room:timer", { roomId: roomKey, ...next })
        emitToRoom(roomKey, "timer_sync", { roomId: roomKey, ...next })
        return next
    }

    // --- Collaborative Quiz Battle (Duplicate Lock + Rematch) ---
    const startBattle = async ({ roomKey, user, quizId = "", quizTitle = "Live Speed Battle", totalRounds = 5 }) => {
        const { room } = await getRoomDetail({ roomKey, userId: user.id })
        const battleId = `battle-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`
        const battleState = {
            battleId,
            quizId: String(quizId || ""),
            quizTitle: sanitizeRoomText(quizTitle) || "Live Speed Battle",
            status: "active",
            startedById: Number(user.id),
            startedByName: sanitizeRoomText(user.name || "Member"),
            currentRound: 0,
            totalRounds: Math.max(1, Math.min(30, Number(totalRounds || 5))),
            startedAt: Date.now(),
        }

        await cache.setJson(`battle:${roomKey}:scores`, {}, 14400)
        await cache.setJson(`battle:${roomKey}:answered`, {}, 14400)
        const updatedRaw = await repo.updateRoom?.({
            roomKey,
            updates: { $set: { activeBattle: battleState } },
        })
        const updated = updatedRaw ? normalizeRoomMembers(updatedRaw) : { ...room, activeBattle: battleState }
        emitToRoom(roomKey, "room:battle", { roomId: roomKey, activeBattle: battleState, leaderboard: [] })
        return { activeBattle: battleState, leaderboard: [], room: updated }
    }

    const submitBattleAnswer = async ({ roomKey, user, questionId = "q", isCorrect, battleId = "", roundIndex = 0 }) => {
        await getRoomDetail({ roomKey, userId: user.id })
        const scoresKey = `battle:${roomKey}:scores`
        const answeredKey = `battle:${roomKey}:answered`

        const board = (await cache.getJson(scoresKey)) || {}
        const answered = (await cache.getJson(answeredKey)) || {}
        const uid = String(user.id)
        const lockKey = `${battleId || "active"}:${uid}:${questionId}:${roundIndex}`

        if (answered[lockKey]) {
            const leaderboard = Object.values(board).sort((a, b) => b.score - a.score)
            return {
                duplicate: true,
                entry: board[uid] || { userId: user.id, name: user.name || "Scholar", score: 0, streak: 0 },
                leaderboard,
            }
        }

        answered[lockKey] = true
        await cache.setJson(answeredKey, answered, 14400)

        const current = board[uid] || {
            userId: user.id,
            name: sanitizeRoomText(user.name || "Scholar") || "Scholar",
            score: 0,
            streak: 0,
        }

        const nextStreak = isCorrect ? current.streak + 1 : 0
        const pointsDelta = isCorrect ? 120 + current.streak * 20 : 20
        const updatedEntry = {
            ...current,
            score: current.score + pointsDelta,
            streak: nextStreak,
        }
        board[uid] = updatedEntry
        await cache.setJson(scoresKey, board, 14400)

        const leaderboard = Object.values(board).sort((a, b) => b.score - a.score)
        emitToRoom(roomKey, "battle_leaderboard", { roomId: roomKey, entry: updatedEntry, leaderboard })
        emitToRoom(roomKey, "room:battle", { roomId: roomKey, leaderboard })
        return { duplicate: false, entry: updatedEntry, leaderboard }
    }

    const rematchBattle = async ({ roomKey, user }) => {
        const { room } = await getRoomDetail({ roomKey, userId: user.id })
        return startBattle({
            roomKey,
            user,
            quizId: room.activeBattle?.quizId || "",
            quizTitle: room.activeBattle?.quizTitle || "Live Speed Battle",
            totalRounds: room.activeBattle?.totalRounds || 5,
        })
    }

    const getBattleLeaderboard = async ({ roomKey, userId }) => {
        await getRoomDetail({ roomKey, userId })
        const board = (await cache.getJson(`battle:${roomKey}:scores`)) || {}
        return Object.values(board).sort((a, b) => b.score - a.score)
    }

    return {
        listMyRooms,
        discoverPublicRooms,
        getInvitePreview,
        createRoom,
        joinByInviteCode,
        joinPublicRoom,
        getRoomDetail,
        updateRoomSettings,
        regenerateInviteCode,
        deleteRoom,
        leaveRoom,
        updateMember,
        kickOrBanMember,
        postMessage,
        editMessage,
        deleteMessage,
        toggleReaction,
        togglePinMessage,
        addGoal,
        updateGoal,
        deleteGoal,
        shareAsset,
        revokeSharedAsset,
        getSharedAssetContent,
        syncRoomTimer,
        startBattle,
        submitBattleAnswer,
        rematchBattle,
        getBattleLeaderboard,
    }
}

const defaultRealtimeRoomService = createRealtimeRoomService()
export default defaultRealtimeRoomService
