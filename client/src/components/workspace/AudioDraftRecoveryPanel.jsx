import { useState, useEffect, useRef } from "react";
import { AlertTriangle, Mic, Sparkles, Trash2 } from "lucide-react";
import {
  listAudioDrafts,
  deleteAudioDraft,
} from "../../lib/audioDraftRecovery.js";

function formatDuration(sec) {
  const total = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function formatBytes(bytes) {
  const b = Math.max(0, Number(bytes) || 0);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AudioDraftRecoveryPanel({
  drafts: controlledDrafts = null,
  onSynthesize,
  onDiscard,
  onCountChange,
  variant = "panel",
  onOpenPanel,
  className = "",
}) {
  const [internalItems, setInternalItems] = useState([]);
  const [loading, setLoading] = useState(controlledDrafts === null);
  const [activeDraftId, setActiveDraftId] = useState(null);
  const [statusAnnouncement, setStatusAnnouncement] = useState("");
  const [previewUrls, setPreviewUrls] = useState({});
  const urlsRef = useRef({});

  const items = controlledDrafts !== null ? controlledDrafts : internalItems;

  useEffect(() => {
    if (controlledDrafts !== null) {
      onCountChange?.(controlledDrafts.length);
      return undefined;
    }
    let active = true;
    listAudioDrafts({ status: ["interrupted", "recording"] })
      .then((list) => {
        if (!active) return;
        setInternalItems(list);
        setLoading(false);
        onCountChange?.(list.length);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [controlledDrafts, onCountChange]);

  useEffect(() => {
    const nextUrls = {};
    const prevUrls = urlsRef.current;

    if (typeof URL?.createObjectURL === "function") {
      for (const item of items) {
        if (item.blob instanceof Blob) {
          nextUrls[item.id] = prevUrls[item.id] || URL.createObjectURL(item.blob);
        }
      }
    }

    for (const [id, url] of Object.entries(prevUrls)) {
      if (!nextUrls[id] && typeof URL?.revokeObjectURL === "function") {
        URL.revokeObjectURL(url);
      }
    }

    urlsRef.current = nextUrls;
    setPreviewUrls(nextUrls);
  }, [items]);

  useEffect(() => {
    return () => {
      if (typeof URL?.revokeObjectURL === "function") {
        for (const url of Object.values(urlsRef.current)) {
          URL.revokeObjectURL(url);
        }
      }
      urlsRef.current = {};
    };
  }, []);

  if (loading || items.length === 0) return null;

  if (variant === "pill") {
    const label = `${items.length} interrupted recording${items.length === 1 ? "" : "s"}`;
    return (
      <button
        type="button"
        onClick={onOpenPanel}
        aria-label={`${label} available to recover`}
        style={{
          backgroundColor: "#fffbeb",
          borderColor: "#d97706",
          color: "#d97706",
        }}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors hover:bg-amber-100/70 ${className}`}
      >
        <Mic className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </button>
    );
  }

  const handleSynthesize = async (draft) => {
    if (!onSynthesize) return;
    setActiveDraftId(draft.id);
    try {
      await onSynthesize(draft);
      setStatusAnnouncement(`Ready to synthesize ${draft.title}`);
    } finally {
      setActiveDraftId(null);
    }
  };

  const handleDiscard = async (draft) => {
    setActiveDraftId(draft.id);
    try {
      if (controlledDrafts === null) {
        await deleteAudioDraft(draft.id);
        setInternalItems((prev) => {
          const next = prev.filter((d) => d.id !== draft.id);
          onCountChange?.(next.length);
          return next;
        });
      }
      await onDiscard?.(draft.id);
      setStatusAnnouncement(`Draft discarded: ${draft.title}`);
    } finally {
      setActiveDraftId(null);
    }
  };

  return (
    <section
      role="region"
      aria-label="Recovered audio drafts"
      className={`rounded-2xl border border-[#d97706]/40 bg-[#fffbeb] p-4 space-y-3 ${className}`}
    >
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {statusAnnouncement}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-[#d97706] shrink-0" />
          <h2 className="font-display-serif text-base font-semibold text-[#1c1926]">
            Interrupted Recordings
          </h2>
          <span className="px-2 py-0.5 rounded-full bg-white border border-[#d97706]/40 text-[#d97706] text-[11px] font-code-mono font-semibold">
            {items.length}
          </span>
        </div>
        <p className="text-xs text-[#3e3a47]">
          Recover unsent audio drafts saved locally before interruption.
        </p>
      </div>

      <ul role="list" className="space-y-2.5">
        {items.map((draft) => {
          const title = draft.title || "Untitled Recording";
          const hasAudio = Boolean(draft.blob || draft.audioBase64);
          const isBusy = activeDraftId === draft.id;
          return (
            <li
              key={draft.id}
              className="rounded-xl bg-white border border-[#e9e4d9] p-3.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#1c1926]">{title}</span>
                    {draft.course && (
                      <span className="px-2 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] text-[11px] font-medium">
                        {draft.course}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-code-mono text-[#686274]">
                    <span>{formatDuration(draft.durationSec)}</span>
                    <span>{formatBytes(draft.sizeBytes)}</span>
                    <time dateTime={draft.updatedAt}>
                      {new Date(draft.updatedAt).toLocaleString()}
                    </time>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy || !hasAudio}
                    aria-disabled={!hasAudio}
                    aria-label={`Resume and synthesize ${title}`}
                    onClick={() => handleSynthesize(draft)}
                    className="btn-violet px-3 py-1.5 text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Resume / Synthesize
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    aria-label={`Discard ${title}`}
                    onClick={() => handleDiscard(draft)}
                    className="px-3 py-1.5 rounded-xl bg-white border border-[#e9e4d9] text-xs font-medium text-[#1c1926] hover:border-[#d97706] hover:text-[#d97706] inline-flex items-center gap-1 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Discard
                  </button>
                </div>
              </div>

              {previewUrls[draft.id] ? (
                <audio
                  controls
                  preload="metadata"
                  src={previewUrls[draft.id]}
                  aria-label={`Preview audio for ${title}`}
                  className="w-full h-9"
                />
              ) : (
                <p className="text-xs text-[#686274]">
                  Audio preview unavailable for this draft.
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
