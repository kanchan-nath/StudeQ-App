import { useState, useRef, useMemo } from "react";
import { Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import {
  getSpeechCapabilities,
  getUnsupportedSpeechMessage,
  createDictationSession,
  stopSpeaking,
} from "../../lib/voiceTutor.js";

export default function VoiceTutorControls({
  onTranscript,
  autoSpeak = false,
  onToggleAutoSpeak,
  disabled = false,
}) {
  const caps = useMemo(() => getSpeechCapabilities(), []);
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState("");
  const sessionRef = useRef(null);

  const toggleMic = () => {
    if (disabled) return;
    setNotice("");
    if (listening) {
      sessionRef.current?.stop();
      setListening(false);
      return;
    }
    if (!caps.recognition) {
      setNotice(getUnsupportedSpeechMessage("recognition"));
      return;
    }
    const session = createDictationSession({
      onFinal: (text) => {
        if (text) onTranscript?.(text);
      },
      onEnd: () => setListening(false),
      onError: () => {
        setListening(false);
        setNotice("Microphone capture stopped. Check mic permissions and try again.");
      },
    });
    if (!session) {
      setNotice(getUnsupportedSpeechMessage("recognition"));
      return;
    }
    sessionRef.current = session;
    setListening(true);
    try {
      session.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={toggleMic}
          disabled={disabled}
          aria-pressed={listening}
          aria-label={listening ? "Stop voice dictation" : "Start voice dictation"}
          className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
            listening
              ? "bg-rose-50 border-rose-200 text-rose-700"
              : "bg-white border-[#e9e4d9] text-[#1c1926] hover:border-[#7c3aed]"
          }`}
        >
          {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-[#7c3aed]" />}
          {listening ? "Listening..." : "Voice Dictate"}
        </button>

        <button
          type="button"
          aria-pressed={autoSpeak}
          onClick={() => {
            if (!caps.synthesis) {
              setNotice(getUnsupportedSpeechMessage("synthesis"));
              return;
            }
            if (autoSpeak) stopSpeaking();
            onToggleAutoSpeak?.(!autoSpeak);
          }}
          className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
            autoSpeak
              ? "bg-[#efe9fd] border-[#d9ccf8] text-[#5b21b6]"
              : "bg-white border-[#e9e4d9] text-[#686274] hover:border-[#7c3aed]"
          }`}
        >
          {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          {autoSpeak ? "Voice Tutor: ON" : "Voice Tutor: OFF"}
        </button>
      </div>

      {notice && (
        <p role="status" className="text-[11px] text-[#d97706] font-medium">
          {notice}
        </p>
      )}
    </div>
  );
}
