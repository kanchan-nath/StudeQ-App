import { ApiError } from "../../utils/Async.js"

const TOKEN_EXPIRY_BUFFER_MS = 60_000

const getHeader = (headers = {}, name) => {
    const target = name.toLowerCase()
    for (const [key, value] of Object.entries(headers || {})) {
        if (key.toLowerCase() === target) {
            return Array.isArray(value) ? value[0] : value
        }
    }
    return undefined
}

/**
 * PayPal REST API v2 adapter for international USD checkout.
 * Controlled by PAYPAL_ENABLED feature flag (default false -> "Coming Soon" UX).
 */
export const createPayPalGatewayAdapter = ({ fetchFn = fetch } = {}) => {
    let cachedToken = null
    let cachedTokenExpiresAt = 0

    const isEnabled = () => {
        return String(process.env.PAYPAL_ENABLED || "false").trim().toLowerCase() === "true"
    }

    const getMode = () => {
        return String(process.env.PAYPAL_MODE || "sandbox").trim().toLowerCase() === "live"
            ? "live"
            : "sandbox"
    }

    const getBaseUrl = () => {
        return getMode() === "live"
            ? "https://api-m.paypal.com"
            : "https://api-m.sandbox.paypal.com"
    }

    const getAccessToken = async () => {
        if (cachedToken && Date.now() < cachedTokenExpiresAt - TOKEN_EXPIRY_BUFFER_MS) {
            return cachedToken
        }

        const clientId = process.env.PAYPAL_CLIENT_ID
        const clientSecret = process.env.PAYPAL_CLIENT_SECRET
        if (!clientId || !clientSecret || clientId.includes("replace_with")) {
            throw new ApiError(503, "PayPal credentials are not configured")
        }

        const authHeader = Buffer.from(`${clientId}:${clientSecret}`).toString("base64")
        const response = await fetchFn(`${getBaseUrl()}/v1/oauth2/token`, {
            method: "POST",
            headers: {
                Authorization: `Basic ${authHeader}`,
                "Content-Type": "application/x-www-form-urlencoded",
            },
            body: "grant_type=client_credentials",
        })

        const data = await response.json().catch(() => ({}))
        if (!response.ok || !data.access_token) {
            throw new ApiError(502, data.error_description || "Failed to obtain PayPal access token")
        }

        const expiresInMs = Number(data.expires_in || 300) * 1000
        cachedToken = data.access_token
        cachedTokenExpiresAt = Date.now() + expiresInMs
        return cachedToken
    }

    const createOrder = async ({
        amountCents,
        currency = "USD",
        referenceId,
        description,
        returnUrl,
        cancelUrl,
    }) => {
        if (!isEnabled()) {
            throw new ApiError(503, "International USD payments via PayPal are coming soon.")
        }
        const accessToken = await getAccessToken()
        const amountValue = (Number(amountCents) / 100).toFixed(2)

        const payload = {
            intent: "CAPTURE",
            purchase_units: [
                {
                    reference_id: referenceId,
                    description,
                    amount: {
                        currency_code: String(currency || "USD").toUpperCase(),
                        value: amountValue,
                    },
                },
            ],
        }

        if (returnUrl || cancelUrl) {
            payload.application_context = {
                ...(returnUrl ? { return_url: returnUrl } : {}),
                ...(cancelUrl ? { cancel_url: cancelUrl } : {}),
            }
        }

        const response = await fetchFn(`${getBaseUrl()}/v2/checkout/orders`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${accessToken}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
        })

        const data = await response.json().catch(() => ({}))
        if (!response.ok) {
            throw new ApiError(502, data.message || "Failed to create PayPal order")
        }
        return data
    }

    const captureOrder = async (paypalOrderId) => {
        if (!paypalOrderId) throw new ApiError(400, "PayPal order ID is required")
        const accessToken = await getAccessToken()
        const response = await fetchFn(
            `${getBaseUrl()}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json",
                },
            }
        )
        const data = await response.json().catch(() => ({}))
        if (!response.ok) {
            throw new ApiError(502, data.message || "Failed to capture PayPal order")
        }
        return data
    }

    const getOrder = async (paypalOrderId) => {
        if (!paypalOrderId) throw new ApiError(400, "PayPal order ID is required")
        const accessToken = await getAccessToken()
        const response = await fetchFn(
            `${getBaseUrl()}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`,
            {
                method: "GET",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json",
                },
            }
        )
        const data = await response.json().catch(() => ({}))
        if (!response.ok) {
            throw new ApiError(502, data.message || "Failed to fetch PayPal order")
        }
        return data
    }

    const verifyWebhookSignature = async ({ headers, rawBody }) => {
        const webhookId = process.env.PAYPAL_WEBHOOK_ID
        if (!webhookId || !rawBody) return false

        const authAlgo = getHeader(headers, "paypal-auth-algo")
        const certUrl = getHeader(headers, "paypal-cert-url")
        const transmissionId = getHeader(headers, "paypal-transmission-id")
        const transmissionSig = getHeader(headers, "paypal-transmission-sig")
        const transmissionTime = getHeader(headers, "paypal-transmission-time")

        if (!authAlgo || !certUrl || !transmissionId || !transmissionSig || !transmissionTime) {
            return false
        }

        let webhookEvent
        try {
            const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : String(rawBody)
            webhookEvent = JSON.parse(bodyStr)
        } catch {
            return false
        }

        const accessToken = await getAccessToken()
        const response = await fetchFn(
            `${getBaseUrl()}/v1/notifications/verify-webhook-signature`,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    auth_algo: authAlgo,
                    cert_url: certUrl,
                    transmission_id: transmissionId,
                    transmission_sig: transmissionSig,
                    transmission_time: transmissionTime,
                    webhook_id: webhookId,
                    webhook_event: webhookEvent,
                }),
            }
        )

        if (!response.ok) return false
        const data = await response.json().catch(() => ({}))
        return data.verification_status === "SUCCESS"
    }

    return {
        isEnabled,
        getMode,
        getBaseUrl,
        getAccessToken,
        createOrder,
        captureOrder,
        getOrder,
        verifyWebhookSignature,
    }
}

const defaultPayPalGateway = createPayPalGatewayAdapter()
export default defaultPayPalGateway
