const DB_NAME = "studeq-audio-drafts";
const DB_VERSION = 1;
const STORE_NAME = "drafts";
const FALLBACK_STORAGE_KEY = "studeq-audio-drafts:v1";
const VALID_STATUSES = new Set(["recording", "interrupted", "ready"]);

const memoryStore = new Map();
let cachedDbPromise = null;

function generateId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function estimateBase64Bytes(b64) {
  if (!b64 || typeof b64 !== "string") return 0;
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

function base64ToBlob(base64, mimeType = "audio/webm") {
  if (!base64 || typeof atob !== "function") return null;
  try {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mimeType });
  } catch {
    return null;
  }
}

function syncFallbackToLocalStorage() {
  try {
    if (typeof globalThis.localStorage === "undefined") return;
    const serializable = [...memoryStore.values()].map((r) => ({
      id: r.id,
      title: r.title,
      course: r.course,
      durationSec: r.durationSec,
      mimeType: r.mimeType,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      sizeBytes: r.sizeBytes,
      status: r.status,
      audioBase64: r.audioBase64 || null,
    }));
    globalThis.localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(serializable));
  } catch {
    // Non-fatal quota/security error; memoryStore retains full Blob
  }
}

function hydrateFallbackFromLocalStorage() {
  if (memoryStore.size > 0) return;
  try {
    if (typeof globalThis.localStorage === "undefined") return;
    const raw = globalThis.localStorage.getItem(FALLBACK_STORAGE_KEY);
    if (!raw) return;
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (!item?.id) continue;
      memoryStore.set(item.id, {
        ...item,
        blob: item.audioBase64 ? base64ToBlob(item.audioBase64, item.mimeType) : null,
      });
    }
  } catch {
    // ignore corrupted localStorage
  }
}

function openDb() {
  if (typeof globalThis.indexedDB === "undefined" || globalThis.indexedDB === null) {
    return Promise.resolve(null);
  }
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise((resolve) => {
    try {
      const req = globalThis.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("by_status", "status", { unique: false });
          store.createIndex("by_updatedAt", "updatedAt", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        cachedDbPromise = null;
        resolve(null);
      };
    } catch {
      cachedDbPromise = null;
      resolve(null);
    }
  });
  return cachedDbPromise;
}

function normalizeRecord(input, existing = null) {
  const status = input.status ?? existing?.status ?? "recording";
  if (!VALID_STATUSES.has(status)) {
    throw new TypeError(`Invalid draft status: ${status}`);
  }
  const now = new Date().toISOString();
  const blob = input.blob !== undefined ? input.blob : existing?.blob ?? null;
  const audioBase64 = input.audioBase64 !== undefined ? input.audioBase64 : existing?.audioBase64 ?? null;
  const mimeType = input.mimeType || blob?.type || existing?.mimeType || "audio/webm";
  const rawDuration = input.durationSec ?? existing?.durationSec ?? 0;
  const durationSec = Number.isFinite(Number(rawDuration)) && Number(rawDuration) >= 0 ? Number(rawDuration) : 0;
  const computedSize =
    typeof input.sizeBytes === "number" && input.sizeBytes >= 0
      ? input.sizeBytes
      : blob instanceof Blob
      ? blob.size
      : audioBase64
      ? estimateBase64Bytes(audioBase64)
      : existing?.sizeBytes ?? 0;

  return {
    id: input.id || existing?.id || generateId(),
    title: String(input.title ?? existing?.title ?? "Untitled Recording").trim() || "Untitled Recording",
    course: String(input.course ?? existing?.course ?? "").trim(),
    durationSec,
    mimeType,
    createdAt: input.createdAt || existing?.createdAt || now,
    updatedAt: input.updatedAt || now,
    sizeBytes: computedSize,
    status,
    blob,
    audioBase64,
  };
}

export async function saveAudioDraft(input = {}) {
  const existing = input.id ? await getAudioDraft(input.id) : null;
  const record = normalizeRecord(input, existing);
  const db = await openDb();
  if (db) {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return { ...record };
  }
  hydrateFallbackFromLocalStorage();
  memoryStore.set(record.id, record);
  syncFallbackToLocalStorage();
  return { ...record };
}

export async function getAudioDraft(id) {
  if (!id || typeof id !== "string") return null;
  const db = await openDb();
  let rec = null;
  if (db) {
    rec = await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } else {
    hydrateFallbackFromLocalStorage();
    rec = memoryStore.get(id) || null;
  }
  if (!rec) return null;
  const blob = rec.blob || (rec.audioBase64 ? base64ToBlob(rec.audioBase64, rec.mimeType) : null);
  return { ...rec, blob };
}

export async function listAudioDrafts(options = {}) {
  const db = await openDb();
  let records = [];
  if (db) {
    records = await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    });
  } else {
    hydrateFallbackFromLocalStorage();
    records = [...memoryStore.values()];
  }

  if (options.status) {
    const allowed = new Set(Array.isArray(options.status) ? options.status : [options.status]);
    records = records.filter((r) => allowed.has(r.status));
  }

  return records
    .map((r) => ({ ...r }))
    .sort((a, b) => {
      const diff = new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      return diff !== 0 ? diff : String(a.id).localeCompare(String(b.id));
    });
}

export async function markDraftInterrupted(id) {
  const existing = await getAudioDraft(id);
  if (!existing) return null;
  return saveAudioDraft({ ...existing, status: "interrupted", updatedAt: new Date().toISOString() });
}

export async function deleteAudioDraft(id) {
  if (!id || typeof id !== "string") return false;
  const existing = await getAudioDraft(id);
  if (!existing) return false;

  const db = await openDb();
  if (db) {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  }
  hydrateFallbackFromLocalStorage();
  const existed = memoryStore.delete(id);
  syncFallbackToLocalStorage();
  return existed;
}

export async function clearAllAudioDrafts() {
  const db = await openDb();
  if (db) {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  memoryStore.clear();
  try {
    globalThis.localStorage?.removeItem(FALLBACK_STORAGE_KEY);
  } catch {
    // ignore
  }
}
