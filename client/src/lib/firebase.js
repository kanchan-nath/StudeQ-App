import { apiFetch, setAuthTokens } from "./api.js";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "studeq-31ecb.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "studeq-31ecb",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "studeq-31ecb.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "555344714646",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-JNQY51GNW4",
};

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

let cachedAuthPromise = null;

async function getFirebaseAuthInstance() {
  if (!isFirebaseConfigured()) {
    throw new Error(
      "Add VITE_FIREBASE_API_KEY and VITE_FIREBASE_APP_ID to client/.env to enable Google and GitHub login."
    );
  }
  if (!cachedAuthPromise) {
    cachedAuthPromise = (async () => {
      const [{ initializeApp, getApps }, authMod] = await Promise.all([
        import("firebase/app"),
        import("firebase/auth"),
      ]);
      const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
      return { auth: authMod.getAuth(app), authMod };
    })();
  }
  return cachedAuthPromise;
}

export async function signInWithFirebaseProvider(providerName, { referralCode = "" } = {}) {
  const { auth, authMod } = await getFirebaseAuthInstance();
  const provider =
    providerName === "github"
      ? new authMod.GithubAuthProvider()
      : new authMod.GoogleAuthProvider();

  if (providerName === "google") {
    provider.setCustomParameters({ prompt: "select_account" });
  }

  const cred = await authMod.signInWithPopup(auth, provider);
  const idToken = await cred.user.getIdToken();

  const res = await apiFetch("/api/auth/firebase", {
    method: "POST",
    body: JSON.stringify({
      idToken,
      ...(referralCode ? { referralCode } : {}),
    }),
  });

  const payload = await res.json();
  if (!res.ok) {
    throw new Error(payload?.message || "Firebase session exchange failed");
  }
  if (payload.data?.accessToken || payload.data?.refreshToken) {
    setAuthTokens({
      accessToken: payload.data?.accessToken,
      refreshToken: payload.data?.refreshToken,
    });
  }
  return payload.data;
}
