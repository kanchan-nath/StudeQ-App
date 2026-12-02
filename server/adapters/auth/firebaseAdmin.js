import fs from "fs"
import { ApiError } from "../../utils/Async.js"

/**
 * Verifies Firebase ID tokens (Email/Password, Google, GitHub OAuth) using
 * firebase-admin Service Account credentials first, with REST fallback if only
 * FIREBASE_WEB_API_KEY is configured.
 */
export const createFirebaseAdminAdapter = ({
    fetchImpl = globalThis.fetch,
    customVerifier = null,
    adminLoader = null,
} = {}) => {
    let adminAuthPromise = null

    const resolveCredentialPayload = () => {
        if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
            return JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)
        }
        if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
            return {
                projectId: process.env.FIREBASE_PROJECT_ID,
                clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
                privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
            }
        }
        if (process.env.FIREBASE_SERVICE_ACCOUNT_PATH && fs.existsSync(process.env.FIREBASE_SERVICE_ACCOUNT_PATH)) {
            return JSON.parse(fs.readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_PATH, "utf8"))
        }
        return null
    }

    const getAdminAuth = async () => {
        if (adminAuthPromise) return adminAuthPromise
        const creds = resolveCredentialPayload()
        if (!creds) return null

        adminAuthPromise = (async () => {
            const loader =
                adminLoader ||
                (async () => {
                    const [{ initializeApp, getApps, cert }, { getAuth }] = await Promise.all([
                        import("firebase-admin/app"),
                        import("firebase-admin/auth"),
                    ])
                    return { initializeApp, getApps, cert, getAuth }
                })

            const { initializeApp, getApps, cert, getAuth } = await loader()
            const appName = `studeq-${creds.projectId || creds.project_id || "default"}`
            const existing = getApps().find((a) => a.name === appName) || getApps()[0]
            const app = existing || initializeApp({ credential: cert(creds) }, appName)
            return getAuth(app)
        })()

        return adminAuthPromise
    }

    const verifyIdToken = async (idToken) => {
        if (!idToken) throw new ApiError(400, "Firebase ID token missing")

        if (typeof customVerifier === "function") {
            return customVerifier(idToken)
        }

        const adminAuth = await getAdminAuth().catch(() => null)
        if (adminAuth) {
            try {
                const decoded = await adminAuth.verifyIdToken(idToken)
                if (!decoded?.uid || !decoded?.email) {
                    throw new ApiError(401, "Firebase account must include an email address")
                }
                return {
                    uid: decoded.uid,
                    email: decoded.email.toLowerCase().trim(),
                    name: decoded.name || decoded.email.split("@")[0],
                    emailVerified: Boolean(decoded.email_verified),
                    provider: decoded.firebase?.sign_in_provider || "firebase",
                }
            } catch (err) {
                if (err instanceof ApiError) throw err
                throw new ApiError(401, "Invalid or expired Firebase ID token")
            }
        }

        const apiKey = process.env.FIREBASE_WEB_API_KEY
        if (!apiKey) {
            throw new ApiError(503, "Firebase authentication is not configured on the server yet")
        }

        const res = await fetchImpl(
            `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ idToken }),
                signal: AbortSignal.timeout(8000),
            }
        )

        if (!res.ok) {
            throw new ApiError(401, "Invalid or expired Firebase ID token")
        }

        const payload = await res.json()
        const fbUser = payload?.users?.[0]
        if (!fbUser?.localId || !fbUser?.email) {
            throw new ApiError(401, "Firebase account must include an email address")
        }

        const providerId = fbUser.providerUserInfo?.[0]?.providerId || "firebase"
        return {
            uid: fbUser.localId,
            email: fbUser.email.toLowerCase().trim(),
            name: fbUser.displayName || fbUser.email.split("@")[0],
            emailVerified: Boolean(fbUser.emailVerified),
            provider: providerId,
        }
    }

    return { verifyIdToken, resolveCredentialPayload }
}

const defaultFirebaseAdapter = createFirebaseAdminAdapter()
export default defaultFirebaseAdapter
