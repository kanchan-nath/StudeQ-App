import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { createPostHogAdapter } from "../adapters/analytics/posthogAdapter.js"

describe("server posthogAdapter", () => {
    it("is a safe no-op when POSTHOG_API_KEY is missing", async () => {
        let ctorCalls = 0
        class MockPostHog {
            constructor() {
                ctorCalls += 1
            }
        }

        const adapter = createPostHogAdapter({
            apiKey: "",
            host: "https://us.i.posthog.com",
            PostHogClass: MockPostHog,
        })

        assert.equal(adapter.isEnabled(), false)
        assert.doesNotThrow(() => adapter.captureEvent({ distinctId: "12", event: "quiz_generated" }))
        assert.doesNotThrow(() => adapter.identifyUser({ distinctId: "12", properties: { plan_id: "pro" } }))
        await adapter.shutdown()
        assert.equal(ctorCalls, 0)
    })

    it("lazily initializes PostHog client, strips PII, captures events, and flushes on shutdown", async () => {
        const calls = { ctor: [], capture: [], identify: [], shutdown: 0 }
        class MockPostHog {
            constructor(key, opts) {
                calls.ctor.push([key, opts])
            }
            capture(payload) {
                calls.capture.push(payload)
            }
            identify(payload) {
                calls.identify.push(payload)
            }
            async shutdown() {
                calls.shutdown += 1
            }
        }

        const adapter = createPostHogAdapter({
            apiKey: "phc_server_key",
            host: "https://eu.i.posthog.com",
            PostHogClass: MockPostHog,
            allowInTest: true,
        })

        assert.equal(calls.ctor.length, 0)
        assert.equal(adapter.isEnabled(), true)

        adapter.identifyUser({
            distinctId: 99,
            properties: {
                plan_id: "free",
                country: "IN",
                email: "should-strip@example.com",
                password: "secret",
            },
        })

        assert.equal(calls.ctor.length, 1)
        assert.deepEqual(calls.ctor[0], [
            "phc_server_key",
            {
                host: "https://eu.i.posthog.com",
                flushAt: 20,
                flushInterval: 10000,
            },
        ])
        assert.deepEqual(calls.identify[0], {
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

        assert.deepEqual(calls.capture[0], {
            distinctId: "99",
            event: "payment_succeeded",
            properties: { provider: "razorpay", amount: 299 },
        })

        await adapter.shutdown()
        assert.equal(calls.shutdown, 1)
    })

    it("swallows SDK runtime errors so API requests never fail", () => {
        const warnings = []
        const mockLogger = { warn: (...args) => warnings.push(args) }
        class FailingPostHog {
            capture() {
                throw new Error("PostHog network hiccup")
            }
            identify() {}
            async shutdown() {}
        }

        const adapter = createPostHogAdapter({
            apiKey: "phc_server_key",
            PostHogClass: FailingPostHog,
            logger: mockLogger,
            allowInTest: true,
        })

        assert.doesNotThrow(() =>
            adapter.captureEvent({ distinctId: "7", event: "note_created", properties: { source: "manual" } })
        )
        assert.equal(warnings.length, 1)
    })
})
