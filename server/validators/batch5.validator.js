import { z } from "zod"

export const checkoutPreviewSchema = z.object({
    planId: z.enum(["pro", "premium"]),
    billingCycle: z.enum(["monthly", "yearly"]).default("monthly"),
    couponCode: z.string().trim().max(40).optional().default(""),
    country: z.string().trim().min(2).max(4).optional().default("IN"),
})

export const verifyBillingSchema = z.object({
    planId: z.enum(["pro", "premium"]).default("pro"),
    billingCycle: z.enum(["monthly", "yearly"]).default("monthly"),
    razorpay_order_id: z.string().trim().min(4),
    razorpay_payment_id: z.string().trim().min(4),
    razorpay_signature: z.string().trim().min(8),
})

export const claimReferralSchema = z.object({
    referralCode: z.string().trim().min(4).max(24),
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
