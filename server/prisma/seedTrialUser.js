import "dotenv/config"
import bcrypt from "bcrypt"
import prisma from "../lib/prisma.js"

export const TRIAL_USER_EMAIL = "trialtask@studeq.app"
export const TRIAL_USER_PASSWORD = "TrialTask@123"
export const TRIAL_USER_NAME = "Trial Task"

export async function seedTrialUser(db = prisma) {
    if (typeof db.$executeRawUnsafe === "function") {
        await db.$executeRawUnsafe(
            `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "isTrial" BOOLEAN NOT NULL DEFAULT false`
        )
    }

    const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS || 10)
    const hashedPassword = await bcrypt.hash(TRIAL_USER_PASSWORD, saltRounds)

    const user = await db.user.upsert({
        where: { email: TRIAL_USER_EMAIL },
        update: {
            name: TRIAL_USER_NAME,
            password: hashedPassword,
            isTrial: true,
            emailVerified: true,
            planId: "free",
        },
        create: {
            name: TRIAL_USER_NAME,
            email: TRIAL_USER_EMAIL,
            password: hashedPassword,
            isTrial: true,
            emailVerified: true,
            country: "IN",
            planId: "free",
            referralCode: "STQ-TRIAL01",
            onboardingGoal: "Ace Midterms & Finals",
            dailyMinutes: 45,
            preferredFormat: "cornell",
        },
        omit: { password: true, refreshToken: true },
    })

    return user
}

const isDirectRun = process.argv[1] && process.argv[1].endsWith("seedTrialUser.js")
if (isDirectRun) {
    seedTrialUser()
        .then((user) => {
            console.log(`Seeded trial user: ${user.email} (id=${user.id}, isTrial=${user.isTrial})`)
            process.exit(0)
        })
        .catch((err) => {
            console.error("Failed to seed trial user:", err)
            process.exit(1)
        })
}
