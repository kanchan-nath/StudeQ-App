/**
 * Wave 3B: Web Speech API Voice Input/Dictation & Voice Tutor TTS Loop
 * Gracefully degrades when SpeechRecognition or speechSynthesis is unavailable.
 */

export function getSpeechCapabilities() {
  if (typeof window === "undefined") {
    return { recognition: false, synthesis: false };
  }
  const RecognitionCtor =
    window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const synthesis =
    typeof window.speechSynthesis !== "undefined" &&
    typeof window.SpeechSynthesisUtterance !== "undefined";
  return {
    recognition: Boolean(RecognitionCtor),
    synthesis,
  };
}

export function getUnsupportedSpeechMessage(feature = "recognition") {
  if (feature === "synthesis") {
    return "Voice playback is not supported in this browser. Try Chrome, Edge, or Safari.";
  }
  return "Voice dictation requires Web Speech API support (Chrome, Edge, or Safari).";
}

export function cleanSpeechText(text = "") {
  return String(text || "")
    .replace(/\[p\.\s*\d+\]/gi, "")
    .replace(/```[\s\S]*?```/g, "code block")
    .replace(/[`*_#>-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function createDictationSession({
  lang = "en-US",
  onInterim,
  onFinal,
  onEnd,
  onError,
} = {}) {
  if (typeof window === "undefined") return null;
  const RecognitionCtor =
    window.SpeechRecognition || window.webkitSpeechRecognition || null;
  if (!RecognitionCtor) return null;

  const rec = new RecognitionCtor();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = false;

  rec.onresult = (event) => {
    let interim = "";
    let finalText = "";
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const chunk = event.results[i][0]?.transcript || "";
      if (event.results[i].isFinal) finalText += chunk;
      else interim += chunk;
    }
    if (interim && typeof onInterim === "function") onInterim(interim.trim());
    if (finalText && typeof onFinal === "function") onFinal(finalText.trim());
  };

  rec.onerror = (event) => {
    if (typeof onError === "function") onError(event?.error || "speech_error");
  };

  rec.onend = () => {
    if (typeof onEnd === "function") onEnd();
  };

  return {
    start: () => rec.start(),
    stop: () => rec.stop(),
  };
}

export function speakText(text = "", { rate = 1.0, lang = "en-US", onEnd } = {}) {
  const caps = getSpeechCapabilities();
  if (!caps.synthesis) return false;
  const cleaned = cleanSpeechText(text);
  if (!cleaned) return false;
  try {
    window.speechSynthesis.cancel();
    const utter = new window.SpeechSynthesisUtterance(cleaned);
    utter.rate = rate;
    utter.lang = lang;
    if (typeof onEnd === "function") utter.onend = onEnd;
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeaking() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}
