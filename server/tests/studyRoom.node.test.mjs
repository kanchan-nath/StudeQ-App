import test from "node:test"
import assert from "node:assert/strict"
import { createRealtimeRoomService } from "../services/realtimeRoomService.js"

function createInMemoryRoomRepo() {
    const store = new Map()
    return {
        store,
        listForUser: async (userId) => {
            const uid = Number(userId)
            return Array.from(store.values()).filter(
                (r) => r.hostId === uid || r.createdById === uid || (r.memberIds || []).includes(uid)
            )
        },
        listPublicRooms: async ({ search = "", course = "" } = {}) => {
            return Array.from(store.values()).filter((r) => {
                if (r.visibility !== "public") return false
                if (course && course !== "All Courses" && r.course !== course) return false
                if (search && !`${r.name} ${r.course} ${r.description}`.toLowerCase().includes(search.toLowerCase())) {
                    return false
                }
                return true
            })
        },
        findByRoomKey: async (roomKey) => store.get(roomKey) || null,
        findByInviteCode: async (code) => {
            const clean = String(code || "").trim().toUpperCase()
            return Array.from(store.values()).find((r) => r.inviteCode === clean) || null
        },
        createRoom: async (payload) => {
            const doc = { ...payload, createdAt: new Date(), updatedAt: new Date() }
            store.set(doc.roomKey, doc)
            return doc
        },
        joinMember: async ({ roomKey, userId, memberDoc }) => {
            const doc = store.get(roomKey)
            const uid = Number(userId)
            if (!doc) return null
            if (doc.isLocked) return null
            if ((doc.bannedUserIds || []).includes(uid)) return null
            if ((doc.memberIds || []).includes(uid)) return null
            if ((doc.memberIds || []).length >= (doc.maxCapacity || 25)) return null
            const updated = {
                ...doc,
                memberIds: [...doc.memberIds, uid],
                members: memberDoc ? [...(doc.members || []), memberDoc] : doc.members || [],
                updatedAt: new Date(),
            }
            store.set(roomKey, updated)
            return updated
        },
        updateRoom: async ({ roomKey, updates }) => {
            const doc = store.get(roomKey)
            if (!doc) return null
            const next = { ...doc }
            if (updates.$set) Object.assign(next, updates.$set)
            if (updates.$push) {
                for (const [k, v] of Object.entries(updates.$push)) {
                    next[k] = [...(next[k] || []), v]
                }
            }
            next.updatedAt = new Date()
            store.set(roomKey, next)
            return next
        },
        deleteRoom: async (roomKey) => {
            const doc = store.get(roomKey) || null
            store.delete(roomKey)
            return doc
        },
        appendMessage: async ({ roomKey, message }) => {
            const doc = store.get(roomKey)
            if (!doc) return null
            const next = {
                ...doc,
                messages: [...(doc.messages || []), message],
                updatedAt: new Date(),
            }
            store.set(roomKey, next)
            return next
        },
    }
}

function createMemoryCache() {
    const map = new Map()
    return {
        getJson: async (key) => (map.has(key) ? JSON.parse(map.get(key)) : null),
        setJson: async (key, value) => {
            map.set(key, JSON.stringify(value))
        },
    }
}

function buildTestHarness() {
    const repo = createInMemoryRoomRepo()
    const cache = createMemoryCache()
    const emitted = []
    const notifications = []
    const assets = {
        note: new Map([
            [
                "note-1",
                { _id: "note-1", userId: 1, title: "SN2 Mechanisms", course: "Organic Chem", summary: "Backside attack" },
            ],
        ]),
        deck: new Map([
            [
                "deck-1",
                { _id: "deck-1", userId: 1, title: "Reagents Deck", course: "Organic Chem", cards: [{ front: "DMSO", back: "Polar aprotic" }] },
            ],
        ]),
        quiz: new Map(),
        rag: new Map(),
    }

    const fakeIO = {
        to: (target) => ({
            emit: (event, payload) => emitted.push({ target, event, payload }),
        }),
    }
    const userSocketMap = new Map([
        [1, new Set(["sock-1"])],
        [2, new Set(["sock-2"])],
        [3, new Set(["sock-3"])],
    ])

    const svc = createRealtimeRoomService({
        repo,
        cache,
        getIO: () => fakeIO,
        getUserSocketMap: () => userSocketMap,
        createNotification: async (payload) => {
            notifications.push(payload)
            return { _id: `notif-${notifications.length}`, ...payload }
        },
        assetLoaders: {
            note: async (id, ownerId) => {
                const item = assets.note.get(id)
                if (!item) return null
                if (ownerId && item.userId !== Number(ownerId)) return null
                return item
            },
            deck: async (id, ownerId) => {
                const item = assets.deck.get(id)
                if (!item) return null
                if (ownerId && item.userId !== Number(ownerId)) return null
                return item
            },
            quiz: async () => null,
            rag: async () => null,
        },
    })

    return { svc, repo, cache, emitted, notifications }
}

test("Study Room: public discovery, invite preview safety, lock/capacity/ban guards", async () => {
    const { svc } = buildTestHarness()

    const pub = await svc.createRoom({
        user: { id: 1, name: "Kanchan Nath" },
        name: "<b>Orgo II Finals</b><script>alert(1)</script>",
        course: "Organic Chem",
        description: "Focused sprint",
        visibility: "public",
        maxCapacity: 2,
    })

    assert.equal(pub.name, "Orgo II Finals")
    assert.equal(pub.visibility, "public")
    assert.equal(pub.members[0].role, "host")
    assert.equal(pub.members[0].initials, "KN")

    const discovered = await svc.discoverPublicRooms({ search: "Orgo", userId: 2 })
    assert.equal(discovered.length, 1)
    assert.equal(discovered[0].messages, undefined)
    assert.equal(discovered[0].inviteCode, undefined)

    const preview = await svc.getInvitePreview({ inviteCode: pub.inviteCode.toLowerCase(), userId: 2 })
    assert.equal(preview.name, "Orgo II Finals")
    assert.equal(preview.memberCount, 1)
    assert.equal(preview.messages, undefined)

    // Join public room as user 2
    const joined2 = await svc.joinPublicRoom({ user: { id: 2, name: "Aarav" }, roomKey: pub.roomKey })
    assert.equal(joined2.memberIds.length, 2)

    // Idempotent rejoin as user 2 succeeds
    const rejoined2 = await svc.joinByInviteCode({ user: { id: 2, name: "Aarav" }, inviteCode: pub.inviteCode })
    assert.equal(rejoined2.memberIds.length, 2)

    // User 3 hits maxCapacity (2/2) -> 409
    await assert.rejects(
        () => svc.joinByInviteCode({ user: { id: 3, name: "Maya" }, inviteCode: pub.inviteCode }),
        (err) => err.statusCode === 409
    )

    // Expand capacity and lock room -> user 3 gets 423
    await svc.updateRoomSettings({ roomKey: pub.roomKey, userId: 1, patch: { maxCapacity: 5, isLocked: true } })
    await assert.rejects(
        () => svc.joinByInviteCode({ user: { id: 3, name: "Maya" }, inviteCode: pub.inviteCode }),
        (err) => err.statusCode === 423
    )

    // Unlock, ban user 2, verify user 2 cannot rejoin (403)
    await svc.updateRoomSettings({ roomKey: pub.roomKey, userId: 1, patch: { isLocked: false } })
    await svc.kickOrBanMember({ roomKey: pub.roomKey, actorId: 1, targetUserId: 2, ban: true })
    await assert.rejects(
        () => svc.joinByInviteCode({ user: { id: 2, name: "Aarav" }, inviteCode: pub.inviteCode }),
        (err) => err.statusCode === 403
    )
})

test("Study Room: host leave auto-promotes earliest moderator, then earliest member, deletes when empty", async () => {
    const { svc } = buildTestHarness()
    const room = await svc.createRoom({
        user: { id: 1, name: "Host One" },
        name: "DSA Group",
        visibility: "public",
    })
    await svc.joinPublicRoom({ user: { id: 2, name: "Member Two" }, roomKey: room.roomKey })
    await svc.joinPublicRoom({ user: { id: 3, name: "Mod Three" }, roomKey: room.roomKey })

    // Promote user 3 to moderator
    await svc.updateMember({ roomKey: room.roomKey, actorId: 1, targetUserId: 3, role: "moderator" })

    // Host 1 leaves -> Moderator 3 should be promoted over earlier non-mod Member 2
    const leave1 = await svc.leaveRoom({ roomKey: room.roomKey, user: { id: 1, name: "Host One" } })
    assert.equal(leave1.deleted, false)
    assert.equal(leave1.promotedHostId, 3)
    assert.equal(leave1.room.hostId, 3)

    // Host 3 leaves -> Member 2 becomes Host
    const leave3 = await svc.leaveRoom({ roomKey: room.roomKey, user: { id: 3, name: "Mod Three" } })
    assert.equal(leave3.promotedHostId, 2)
    assert.equal(leave3.room.hostId, 2)

    // Last member 2 leaves -> room auto-deletes
    const leave2 = await svc.leaveRoom({ roomKey: room.roomKey, user: { id: 2, name: "Member Two" } })
    assert.equal(leave2.deleted, true)
})

test("Study Room: RBAC, chat XSS/dedupe/mentions/reactions/pins/mute, and rate limit", async () => {
    const { svc, notifications } = buildTestHarness()
    const room = await svc.createRoom({ user: { id: 1, name: "Kanchan" }, name: "Physics Lab", visibility: "public" })
    await svc.joinPublicRoom({ user: { id: 2, name: "Riya" }, roomKey: room.roomKey })

    // Regular member cannot delete room or regenerate invite code
    await assert.rejects(
        () => svc.deleteRoom({ roomKey: room.roomKey, userId: 2 }),
        (err) => err.statusCode === 403
    )
    await assert.rejects(
        () => svc.regenerateInviteCode({ roomKey: room.roomKey, userId: 2 }),
        (err) => err.statusCode === 403
    )

    // Post message with XSS + @mention + clientMessageId
    const posted = await svc.postMessage({
        roomKey: room.roomKey,
        user: { id: 1, name: "Kanchan" },
        text: "Hey @Riya check <script>evil()</script> this derivation!",
        clientMessageId: "cid-101",
    })
    const chatMsg = posted.messages.find((m) => m.clientMessageId === "cid-101")
    assert.ok(chatMsg)
    assert.equal(chatMsg.text.includes("<script>"), false)
    assert.equal(notifications.length, 1)
    assert.equal(notifications[0].type, "room_mention")
    assert.equal(notifications[0].userId, 2)

    // Duplicate clientMessageId does not append twice
    const countBefore = posted.messages.length
    const deduped = await svc.postMessage({
        roomKey: room.roomKey,
        user: { id: 1, name: "Kanchan" },
        text: "Hey @Riya check this derivation!",
        clientMessageId: "cid-101",
    })
    assert.equal(deduped.messages.length, countBefore)

    // Reaction toggle on and off
    const reacted = await svc.toggleReaction({ roomKey: room.roomKey, userId: 2, messageId: chatMsg.id, emoji: "🔥" })
    assert.equal(reacted.messages.find((m) => m.id === chatMsg.id).reactions[0].userIds.includes(2), true)

    // Pin requires host/mod
    await assert.rejects(
        () => svc.togglePinMessage({ roomKey: room.roomKey, userId: 2, messageId: chatMsg.id }),
        (err) => err.statusCode === 403
    )
    const pinned = await svc.togglePinMessage({ roomKey: room.roomKey, userId: 1, messageId: chatMsg.id })
    assert.equal(pinned.messages.find((m) => m.id === chatMsg.id).pinned, true)

    // Mute user 2 -> posting blocked (403)
    await svc.updateMember({ roomKey: room.roomKey, actorId: 1, targetUserId: 2, muted: true })
    await assert.rejects(
        () => svc.postMessage({ roomKey: room.roomKey, user: { id: 2, name: "Riya" }, text: "Can I talk?" }),
        (err) => err.statusCode === 403
    )

    // Rate limit enforcement (15 messages per 10s -> 16th throws 429)
    for (let i = 0; i < 14; i++) {
        await svc.postMessage({ roomKey: room.roomKey, user: { id: 1, name: "Kanchan" }, text: `Ping ${i}` })
    }
    await assert.rejects(
        () => svc.postMessage({ roomKey: room.roomKey, user: { id: 1, name: "Kanchan" }, text: "Too fast!" }),
        (err) => err.statusCode === 429
    )
})

test("Study Room: live read-only shared assets, collaborative goals, timer sync, and battle duplicate lock", async () => {
    const { svc } = buildTestHarness()
    const room = await svc.createRoom({ user: { id: 1, name: "Kanchan" }, name: "Bio Studio", visibility: "public" })
    await svc.joinPublicRoom({ user: { id: 2, name: "Aarav" }, roomKey: room.roomKey })

    // Collaborative goals (member 2 can add & toggle)
    const withGoal = await svc.addGoal({ roomKey: room.roomKey, user: { id: 2, name: "Aarav" }, title: "Finish Ch.7" })
    assert.equal(withGoal.goals.length, 1)
    const toggledGoal = await svc.updateGoal({
        roomKey: room.roomKey,
        user: { id: 1, name: "Kanchan" },
        goalId: withGoal.goals[0].id,
        done: true,
    })
    assert.equal(toggledGoal.goals[0].done, true)

    // Live read-only shared asset (user 1 shares owned note; user 2 reads; user 1 revokes -> 404)
    const withAsset = await svc.shareAsset({
        roomKey: room.roomKey,
        user: { id: 1, name: "Kanchan" },
        assetType: "note",
        assetId: "note-1",
    })
    assert.equal(withAsset.sharedAssets.length, 1)
    const sharedId = withAsset.sharedAssets[0].id
    const fetched = await svc.getSharedAssetContent({ roomKey: room.roomKey, userId: 2, sharedAssetId: sharedId })
    assert.equal(fetched.readOnly, true)
    assert.equal(fetched.content.title, "SN2 Mechanisms")

    await svc.revokeSharedAsset({ roomKey: room.roomKey, userId: 1, sharedAssetId: sharedId })
    await assert.rejects(
        () => svc.getSharedAssetContent({ roomKey: room.roomKey, userId: 2, sharedAssetId: sharedId }),
        (err) => err.statusCode === 404
    )

    // Collaborative Focus Timer (member 2 can start and sync with endsAt + serverNow)
    const timer = await svc.syncRoomTimer({
        roomKey: room.roomKey,
        user: { id: 2, name: "Aarav" },
        running: true,
        durationSec: 1500,
        remainingSec: 1500,
        presetLabel: "25/5 Pomodoro",
    })
    assert.equal(timer.running, true)
    assert.ok(timer.endsAt > timer.serverNow)

    // Collaborative Quiz Battle + duplicate-submit lock + rematch
    const started = await svc.startBattle({
        roomKey: room.roomKey,
        user: { id: 2, name: "Aarav" },
        quizId: "quiz-1",
        quizTitle: "SN2 Blitz",
        totalRounds: 3,
    })
    const battleId = started.activeBattle.battleId

    const ans1 = await svc.submitBattleAnswer({
        roomKey: room.roomKey,
        user: { id: 2, name: "Aarav" },
        questionId: "q-1",
        isCorrect: true,
        battleId,
        roundIndex: 0,
    })
    assert.equal(ans1.duplicate, false)
    assert.equal(ans1.entry.score, 120)

    // Duplicate click on same round does NOT double-score
    const ansDup = await svc.submitBattleAnswer({
        roomKey: room.roomKey,
        user: { id: 2, name: "Aarav" },
        questionId: "q-1",
        isCorrect: true,
        battleId,
        roundIndex: 0,
    })
    assert.equal(ansDup.duplicate, true)
    assert.equal(ansDup.entry.score, 120)

    // Rematch resets leaderboard cleanly
    const rematch = await svc.rematchBattle({ roomKey: room.roomKey, user: { id: 1, name: "Kanchan" } })
    assert.equal(rematch.leaderboard.length, 0)
    assert.notEqual(rematch.activeBattle.battleId, battleId)
})
