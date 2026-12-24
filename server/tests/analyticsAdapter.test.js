import { jest } from "@jest/globals"
import {
    createPostHogAdapter,
} from "../adapters/analytics/posthogAdapter.js"

describe("server posthogAdapter", () => {
    it("is a safe no-op when POSTHOG_API_KEY is missing", async () => {
        const mockCtor = jest.fn()
        const adapter = createPostHogAdapter({
            apiKey: "",
            host: "https://us.i.posthog.com",
            PostHogClass: mockCtor,
        })

        expect(adapter.isEnabled()).toBe(false)
        expect(() => adapter.captureEvent({ distinctId: "12", event: "quiz_generated" })).not.toThrow()
        expect(() => adapter.identifyUser({ distinctId: "12", properties: { plan_id: "pro" } })).not.toThrow()
        await expect(adapter.shutdown()).resolves.toBeUndefined()
        expect(mockCtor).not.toHaveBeenCalled()
    })

    it("lazily initializes PostHog client, captures non-PII events, and flushes on shutdown", async () => {
        const mockCapture = jest.fn()
        const mockIdentify = jest.fn()
        const mockShutdown = jest.fn().mockResolvedValue(undefined)
        const mockCtor = jest.fn().mockImplementation(() => ({
            capture: mockCapture,
            identify: mockIdentify,
            shutdown: mockShutdown,
        }))

        const adapter = createPostHogAdapter({
            apiKey: "phc_server_key",
            host: "https://eu.i.posthog.com",
            PostHogClass: mockCtor,
            allowInTest: true,
        })

        expect(mockCtor).not.toHaveBeenCalled()
        expect(adapter.isEnabled()).toBe(true)

        adapter.identifyUser({
            distinctId: 99,
            properties: {
                plan_id: "free",
                country: "IN",
                email: "should-strip@example.com",
                password: "secret",
            },
        })

        expect(mockCtor).toHaveBeenCalledTimes(1)
        expect(mockCtor).toHaveBeenCalledWith("phc_server_key", {
            host: "https://eu.i.posthog.com",
            flushAt: 20,
            flushInterval: 10000,
        })
        expect(mockIdentify).toHaveBeenCalledWith({
            distinctId: "99",
            properties: {
                plan_id: "free",
                country: "IN",
            },
        })

        adapter.captureEvent({
            distinctId: 99,
            event: "payment_succeeded",
            properties: { provider: "razorpay", amount: 299, email: "strip@me.com" },
        })

        expect(mockCapture).toHaveBeenCalledWith({
            distinctId: "99",
            event: "payment_succeeded",
            properties: { provider: "razorpay", amount: 299 },
        })

        await adapter.shutdown()
        expect(mockShutdown).toHaveBeenCalledTimes(1)
    })

    it("swallows SDK runtime errors so API requests never fail", () => {
        const mockLogger = { warn: jest.fn(), error: jest.fn() }
        const mockCtor = jest.fn().mockImplementation(() => ({
            capture: () => {
                throw new Error("PostHog network hiccup")
            },
            identify: jest.fn(),
            shutdown: jest.fn(),
        }))

        const adapter = createPostHogAdapter({
            apiKey: "phc_server_key",
            PostHogClass: mockCtor,
            logger: mockLogger,
            allowInTest: true,
        })

        expect(() =>
            adapter.captureEvent({ distinctId: "7", event: "note_created", properties: { source: "manual" } })
        ).not.toThrow()
        expect(mockLogger.warn).toHaveBeenCalled()
    })
})
