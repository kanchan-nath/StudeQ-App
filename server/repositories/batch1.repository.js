import prisma from "../lib/prisma.js"
import { Note } from "../models/note.model.js"

export const createUserRepository = (db = prisma) => ({
    findByEmail: (email) =>
        db.user.findUnique({ where: { email: String(email).toLowerCase().trim() } }),

    findSafeById: (id) =>
        db.user.findUnique({
            where: { id: Number(id) },
            omit: { password: true, refreshToken: true },
        }),

    findByReferralCode: (code) =>
        db.user.findUnique({
            where: { referralCode: code },
            select: { id: true, name: true, email: true, notifyReferral: true },
        }),

    createUser: (data) =>
        db.user.create({
            data,
            omit: { password: true, refreshToken: true },
        }),

    updateRefreshToken: (id, hashedRefreshToken) =>
        db.user.update({
            where: { id: Number(id) },
            data: { refreshToken: hashedRefreshToken },
        }),

    saveOnboarding: async ({ userId, goal, courses, dailyMinutesGoal, preferredFormat }) => {
        const updatedUser = await db.user.update({
            where: { id: Number(userId) },
            data: {
                onboardingGoal: goal,
                dailyMinutes: dailyMinutesGoal,
                preferredFormat,
            },
            omit: { password: true, refreshToken: true },
        })

        for (const title of courses) {
            await db.course.upsert({
                where: { userId_title: { userId: Number(userId), title } },
                create: { userId: Number(userId), title },
                update: {},
            })
        }

        const savedCourses = await db.course.findMany({
            where: { userId: Number(userId) },
            orderBy: { createdAt: "asc" },
        })

        return { user: updatedUser, courses: savedCourses }
    },

    listCourses: (userId) =>
        db.course.findMany({
            where: { userId: Number(userId) },
            orderBy: { createdAt: "asc" },
        }),

    upsertCourse: ({ userId, title, code = null, color = "#7c3aed" }) =>
        db.course.upsert({
            where: { userId_title: { userId: Number(userId), title } },
            create: { userId: Number(userId), title, code, color },
            update: { code, color },
        }),
})

export const createNoteRepository = (NoteModel = Note) => ({
    create: (payload) => NoteModel.create(payload),

    findByUser: ({ userId, course = "All Courses", limit = 30 }) => {
        const filter = { userId: Number(userId) }
        if (course && course !== "All Courses") {
            filter.course = course
        }
        return NoteModel.find(filter).sort({ isPinned: -1, createdAt: -1 }).limit(limit).lean()
    },

    findOneOwned: ({ id, userId }) =>
        NoteModel.findOne({ _id: id, userId: Number(userId) }).lean(),

    updateOwned: ({ id, userId, updates }) =>
        NoteModel.findOneAndUpdate(
            { _id: id, userId: Number(userId) },
            updates,
            { returnDocument: "after" }
        ).lean(),

    deleteOwned: ({ id, userId }) =>
        NoteModel.findOneAndDelete({ _id: id, userId: Number(userId) }).lean(),
})

export const userRepository = createUserRepository()
export const noteRepository = createNoteRepository()
