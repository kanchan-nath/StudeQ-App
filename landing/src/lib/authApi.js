import { appHref } from "./appUrl";

export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"
).replace(/\/+$/, "");

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "studeq-31ecb.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "studeq-31ecb",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "studeq-31ecb.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "555344714646",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || "G-JNQY51GNW4",
};

let authPromise = null;

export function isFirebaseReady() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

async function getFirebaseAuth() {
  if (!isFirebaseReady()) {
    throw new Error(
      "Add NEXT_PUBLIC_FIREBASE_API_KEY and NEXT_PUBLIC_FIREBASE_APP_ID in landing/.env.local to enable Google/GitHub sign-in."
    );
  }
  if (!authPromise) {
    authPromise = (async () => {
      const [{ initializeApp, getApps }, authMod] = await Promise.all([
        import("firebase/app"),
        import("firebase/auth"),
      ]);
      const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
      return { auth: authMod.getAuth(app), authMod };
    })();
  }
  return authPromise;
}

export async function authRequest(path, body) {
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.message || "Authentication request failed");
  }
  return payload.data;
}

export async function signInWithProvider(providerName, { referralCode = "" } = {}) {
  const { auth, authMod } = await getFirebaseAuth();
  const provider =
    providerName === "github"
      ? new authMod.GithubAuthProvider()
      : new authMod.GoogleAuthProvider();

  if (providerName === "google") {
    provider.setCustomParameters({ prompt: "select_account" });
  }

  const cred = await authMod.signInWithPopup(auth, provider);
  const idToken = await cred.user.getIdToken();

  return authRequest("/api/auth/firebase", {
    idToken,
    ...(referralCode ? { referralCode } : {}),
  });
}

export function redirectToWorkspace() {
  if (typeof window !== "undefined") {
    window.location.href = appHref("/dashboard");
  }
}
