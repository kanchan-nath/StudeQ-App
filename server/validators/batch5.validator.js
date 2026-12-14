import { z } from "zod"

export const checkoutPreviewSchema = z
    .object({
        planId: z.enum(["pro", "premium"]).optional(),
        packId: z.enum(["cram_300", "booster_1000"]).optional(),
        billingCycle: z.enum(["monthly", "yearly", "one_time"]).default("monthly"),
        couponCode: z.string().trim().max(40).optional().default(""),
        country: z.string().trim().min(2).max(4).optional().default("IN"),
        currency: z.enum(["INR", "USD"]).optional().default("INR"),
        idempotencyKey: z.string().trim().max(80).optional(),
        returnUrl: z.string().url().optional(),
        cancelUrl: z.string().url().optional(),
    })
    .refine((d) => Boolean(d.planId || d.packId), {
        message: "Either planId or packId is required",
    })

export const verifyBillingSchema = z.object({
    planId: z.enum(["pro", "premium"]).optional(),
    packId: z.enum(["cram_300", "booster_1000"]).optional(),
    billingCycle: z.enum(["monthly", "yearly", "one_time"]).default("monthly"),
    razorpay_order_id: z.string().trim().min(4),
    razorpay_payment_id: z.string().trim().min(4),
    razorpay_signature: z.string().trim().min(8),
})

export const capturePayPalSchema = z.object({
    paypalOrderId: z.string().trim().min(4),
})

export const claimReferralSchema = z.object({
    referralCode: z.string().trim().min(4).max(24),
})

export const updateProfileSchema = z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(80).optional(),
    bio: z.string().trim().max(300).optional().nullable(),
    grade: z.string().trim().max(60).optional().nullable(),
    institution: z.string().trim().max(120).optional().nullable(),
    country: z.string().trim().min(2).max(4).optional(),
    preferredCurrency: z.enum(["INR", "USD"]).optional(),
    onboardingGoal: z.string().trim().max(160).optional().nullable(),
    dailyMinutes: z.coerce.number().int().min(10).max(480).optional(),
    focusMinutes: z.coerce.number().int().min(10).max(120).optional(),
    preferredFormat: z.enum(["cornell", "bionic", "outline", "summary"]).optional(),
    notifyEmailDigest: z.boolean().optional(),
    notifyReferral: z.boolean().optional(),
    notifyCreditExpiry: z.boolean().optional(),
    notifyMarketing: z.boolean().optional(),
    notifyProductUpdates: z.boolean().optional(),
})

export const changePasswordSchema = z.object({
    currentPassword: z.string().min(1, "Current password is required").optional(),
    newPassword: z.string().min(8, "New password must be at least 8 characters").max(128),
})

export const firebaseExchangeSchema = z.object({
    idToken: z.string().trim().min(20, "Firebase idToken is required"),
    referralCode: z.string().trim().max(24).optional(),
    country: z.string().trim().max(4).optional().default("IN"),
})

export const requestOtpSchema = z.object({
    email: z.string().trim().email("Valid email is required").transform((v) => v.toLowerCase()),
    purpose: z.enum(["verify_email", "reset_password"]).default("verify_email"),
})

export const verifyOtpSchema = z.object({
    email: z.string().trim().email().transform((v) => v.toLowerCase()),
    otp: z.string().trim().regex(/^\d{6}$/, "6-digit OTP is required"),
    purpose: z.enum(["verify_email", "reset_password"]).default("verify_email"),
})

export const resetPasswordSchema = z.object({
    email: z.string().trim().email().transform((v) => v.toLowerCase()),
    otp: z.string().trim().regex(/^\d{6}$/, "6-digit OTP is required"),
    newPassword: z.string().min(8, "Password must be at least 8 characters").max(128),
})
