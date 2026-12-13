const SOUND_PREF_KEY = "studeq_notif_sound_enabled";
const MIN_PLAY_INTERVAL_MS = 400;

let sharedAudioCtx = null;
let lastPlayedAt = 0;
let gestureListenerAttached = false;

const safeGetStorage = (key) => {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
};

const safeSetStorage = (key, value) => {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, value);
    }
  } catch {
    // non-fatal storage error (private browsing / quota)
  }
};

export const isNotificationSoundEnabled = () => {
  const raw = safeGetStorage(SOUND_PREF_KEY);
  if (raw === null) return true;
  return raw !== "false";
};

export const setNotificationSoundEnabled = (enabled) => {
  const next = Boolean(enabled);
  safeSetStorage(SOUND_PREF_KEY, String(next));
  return next;
};

const getAudioContext = () => {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
};

/**
 * Unlocks Web AudioContext on the first user interaction so browser autoplay policies
 * allow subsequent in-app notification chimes to play cleanly.
 */
export const initNotificationAudioUnlock = () => {
  if (typeof window === "undefined" || gestureListenerAttached) return;
  gestureListenerAttached = true;

  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended" && typeof ctx.resume === "function") {
      ctx.resume().catch(() => {});
    }
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };

  window.addEventListener("pointerdown", unlock, { passive: true, once: true });
  window.addEventListener("keydown", unlock, { passive: true, once: true });
};

const TONE_PRESETS = {
  success: [
    { freq: 523.25, start: 0, duration: 0.11, gain: 0.08, type: "sine" },     // C5
    { freq: 659.25, start: 0.08, duration: 0.12, gain: 0.09, type: "sine" },  // E5
    { freq: 783.99, start: 0.16, duration: 0.22, gain: 0.08, type: "triangle" }, // G5
  ],
  error: [
    { freq: 329.63, start: 0, duration: 0.11, gain: 0.08, type: "triangle" }, // E4
    { freq: 261.63, start: 0.12, duration: 0.18, gain: 0.09, type: "triangle" }, // C4
  ],
  info: [
    { freq: 698.46, start: 0, duration: 0.14, gain: 0.07, type: "sine" }, // F5
    { freq: 880.0, start: 0.09, duration: 0.18, gain: 0.06, type: "sine" }, // A5
  ],
};

/**
 * Synthesizes a subtle, studio-grade notification chime using Web Audio API.
 * Never throws if audio is unavailable, muted, or blocked by autoplay policy.
 */
export const playNotificationSound = (kind = "info", { force = false } = {}) => {
  if (!force && !isNotificationSoundEnabled()) return false;

  const nowMs = Date.now();
  if (!force && nowMs - lastPlayedAt < MIN_PLAY_INTERVAL_MS) return false;

  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === "suspended" && typeof ctx.resume === "function") {
      ctx.resume().catch(() => {});
    }
    if (ctx.state === "suspended") return false;

    const normalizedKind =
      kind === "synthesis_completed" || kind === "completed" || kind === "success"
        ? "success"
        : kind === "synthesis_failed" || kind === "failed" || kind === "error"
        ? "error"
        : "info";

    const notes = TONE_PRESETS[normalizedKind] || TONE_PRESETS.info;
    const baseTime = ctx.currentTime;

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freq, baseTime + note.start);

      gainNode.gain.setValueAtTime(0.0001, baseTime + note.start);
      gainNode.gain.exponentialRampToValueAtTime(note.gain, baseTime + note.start + 0.015);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, baseTime + note.start + note.duration);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(baseTime + note.start);
      osc.stop(baseTime + note.start + note.duration + 0.02);
    }

    lastPlayedAt = nowMs;
    return true;
  } catch {
    return false;
  }
};

export const resetNotificationSoundForTest = () => {
  sharedAudioCtx = null;
  lastPlayedAt = 0;
  gestureListenerAttached = false;
};
