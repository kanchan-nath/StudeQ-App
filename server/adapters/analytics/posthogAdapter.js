import { PostHog } from "posthog-node"
import defaultLogger from "../../logger/index.js"

const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com"

const PII_KEYS = new Set([
    "email",
    "password",
    "name",
    "phone",
    "token",
    "accessToken",
    "refreshToken",
])

const sanitizeProperties = (properties = {}) => {
    if (!properties || typeof properties !== "object") return {}
    const clean = {}
    for (const [key, value] of Object.entries(properties)) {
        if (PII_KEYS.has(key) || value === undefined) continue
        clean[key] = value
    }
    return clean
}

export const createPostHogAdapter = ({
    apiKey = process.env.POSTHOG_API_KEY || "",
    host = process.env.POSTHOG_HOST || DEFAULT_POSTHOG_HOST,
    PostHogClass = PostHog,
    logger = defaultLogger,
    allowInTest = false,
} = {}) => {
    let client = null

    const isEnabled = () => {
        if (!allowInTest && process.env.NODE_ENV === "test") return false
        return Boolean(String(apiKey || "").trim())
    }

    const getClient = () => {
        if (!isEnabled()) return null
        if (!client) {
            client = new PostHogClass(String(apiKey).trim(), {
                host: String(host || DEFAULT_POSTHOG_HOST).trim(),
                flushAt: 20,
                flushInterval: 10000,
            })
        }
        return client
    }

    const captureEvent = ({ distinctId, event, properties = {} } = {}) => {
        if (distinctId === undefined || distinctId === null || distinctId === "" || !event) return
        try {
            const ph = getClient()
            if (!ph) return
            ph.capture({
                distinctId: String(distinctId),
                event: String(event),
                properties: sanitizeProperties(properties),
            })
        } catch (err) {
            logger?.warn?.("PostHog captureEvent failed (non-fatal):", err?.message || err)
        }
    }

    const identifyUser = ({ distinctId, properties = {} } = {}) => {
        if (distinctId === undefined || distinctId === null || distinctId === "") return
        try {
            const ph = getClient()
            if (!ph) return
            ph.identify({
                distinctId: String(distinctId),
                properties: sanitizeProperties(properties),
            })
        } catch (err) {
            logger?.warn?.("PostHog identifyUser failed (non-fatal):", err?.message || err)
        }
    }

    const shutdown = async () => {
        if (!client) return
        try {
            await client.shutdown()
        } catch (err) {
            logger?.warn?.("PostHog shutdown failed (non-fatal):", err?.message || err)
        } finally {
            client = null
        }
    }

    return {
        isEnabled,
        captureEvent,
        identifyUser,
        shutdown,
    }
}

const defaultPostHogAdapter = createPostHogAdapter()

export const captureServerEvent = (payload) => defaultPostHogAdapter.captureEvent(payload)
export const identifyServerUser = (payload) => defaultPostHogAdapter.identifyUser(payload)
export const shutdownPostHog = () => defaultPostHogAdapter.shutdown()

export default defaultPostHogAdapter
