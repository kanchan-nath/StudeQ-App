import { z } from "zod"

export const blogBroadcastSchema = z.object({
    title: z.string().trim().min(4, "Blog title is required").max(160),
    excerpt: z.string().trim().min(10, "Excerpt is required").max(500),
    url: z.string().trim().url("Valid blog post URL is required"),
    tag: z.string().trim().max(40).optional().default("Study Guide"),
    readTime: z.string().trim().max(30).optional().default("5 min read"),
    ctaLabel: z.string().trim().max(40).optional().default("Read Full Article"),
    testOnlyEmail: z.string().trim().email().optional().or(z.literal("")),
})

export const featureBroadcastSchema = z.object({
    title: z.string().trim().min(4, "Feature title is required").max(160),
    summary: z.string().trim().min(10, "Summary is required").max(600),
    highlights: z.array(z.string().trim().min(2).max(160)).max(6).optional().default([]),
    url: z.string().trim().url("Valid feature URL is required").optional(),
    ctaLabel: z.string().trim().max(40).optional().default("Try It in StudeQ"),
    testOnlyEmail: z.string().trim().email().optional().or(z.literal("")),
})

export const studyRoomInviteEmailSchema = z.object({
    toEmail: z.string().trim().email("Valid recipient email is required"),
    recipientName: z.string().trim().max(80).optional(),
    roomName: z.string().trim().min(2).max(100),
    inviteCode: z.string().trim().min(2).max(40).optional(),
    joinUrl: z.string().trim().url().optional(),
})
