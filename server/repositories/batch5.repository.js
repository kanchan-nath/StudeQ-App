import prisma from "../lib/prisma.js"

export const createBatch5Repository = (db = prisma) => ({
    findSubscriptionByUserId: (userId) =>
        db.subscription.findUnique({ where: { userId: Number(userId) } }),

    upsertOrderPending: ({ userId, planId, billingCycle, razorpayOrderId }) =>
        db.subscription.upsert({
            where: { userId: Number(userId) },
            create: {
                userId: Number(userId),
                planId,
                billingCycle,
                status: "pending",
                razorpayOrderId,
            },
            update: {
                planId,
                billingCycle,
                status: "pending",
                razorpayOrderId,
            },
        }),

    activateUserPlan: async ({
        userId,
        planId,
        billingCycle = "monthly",
        razorpayOrderId = null,
        razorpaySubscriptionId = null,
    }) => {
        const periodDays = billingCycle === "yearly" ? 365 : 30
        const currentPeriodEnd = new Date(Date.now() + periodDays * 86400 * 1000)

        const [user, subscription] = await db.$transaction([
            db.user.update({
                where: { id: Number(userId) },
                data: { planId },
                omit: { password: true, refreshToken: true },
            }),
            db.subscription.upsert({
                where: { userId: Number(userId) },
                create: {
                    userId: Number(userId),
                    planId,
                    billingCycle,
                    status: "active",
                    razorpayOrderId,
                    razorpaySubscriptionId,
                    currentPeriodEnd,
                },
                update: {
                    planId,
                    billingCycle,
                    status: "active",
                    ...(razorpayOrderId ? { razorpayOrderId } : {}),
                    ...(razorpaySubscriptionId ? { razorpaySubscriptionId } : {}),
                    currentPeriodEnd,
                },
            }),
        ])
        return { user, subscription }
    },

    findSubscriptionByOrderId: (razorpayOrderId) =>
        db.subscription.findFirst({ where: { razorpayOrderId } }),

    markSubscriptionPastDue: (userId) =>
        db.subscription.update({
            where: { userId: Number(userId) },
            data: { status: "past_due" },
        }),

    findUserByFirebaseOrEmail: async ({ firebaseUid, email }) => {
        if (firebaseUid) {
            const byUid = await db.user.findUnique({
                where: { firebaseUid },
                omit: { password: true, refreshToken: true },
            })
            if (byUid) return byUid
        }
        return db.user.findUnique({
            where: { email: String(email).toLowerCase().trim() },
            omit: { password: true, refreshToken: true },
        })
    },

    linkFirebaseAccount: ({ userId, firebaseUid, emailVerified = true }) =>
        db.user.update({
            where: { id: Number(userId) },
            data: { firebaseUid, emailVerified },
            omit: { password: true, refreshToken: true },
        }),

    markEmailVerified: (email) =>
        db.user.update({
            where: { email: String(email).toLowerCase().trim() },
            data: { emailVerified: true },
            omit: { password: true, refreshToken: true },
        }),

    updatePasswordHash: ({ email, hashedPassword }) =>
        db.user.update({
            where: { email: String(email).toLowerCase().trim() },
            data: { password: hashedPassword, refreshToken: null },
            omit: { password: true, refreshToken: true },
        }),
})

export const batch5Repository = createBatch5Repository()
