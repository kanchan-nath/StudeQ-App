import { useRef, useState } from "react";
import { ImagePlus, Trash2, CheckCircle2, AlertCircle } from "lucide-react";

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export default function PhotoOcrCaptureInput({
  files = [],
  onFilesChange,
  onError,
  maxFiles = 5,
  compact = false,
}) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState("");

  const addFiles = (incomingList) => {
    const incoming = Array.from(incomingList || []);
    if (!incoming.length) return;
    setLocalError("");
    onError?.("");

    const next = [...files];
    for (const file of incoming) {
      if (next.length >= maxFiles) {
        const msg = `Maximum ${maxFiles} photos per synthesis session.`;
        setLocalError(msg);
        onError?.(msg);
        break;
      }
      const extOk = /\.(png|jpe?g|webp)$/i.test(file.name || "");
      if (!ALLOWED_IMAGE_TYPES.has(file.type) && !extOk) {
        const msg = `"${file.name}" is not a supported image (use PNG, JPG, or WebP).`;
        setLocalError(msg);
        onError?.(msg);
        continue;
      }
      if (file.size === 0) {
        const msg = `"${file.name}" is empty (0 bytes).`;
        setLocalError(msg);
        onError?.(msg);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        const msg = `"${file.name}" exceeds the 10 MB per-photo limit.`;
        setLocalError(msg);
        onError?.(msg);
        continue;
      }
      next.push(file);
    }
    onFilesChange?.(next);
  };

  const removeAt = (idx) => {
    setLocalError("");
    onError?.("");
    onFilesChange?.(files.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-2.5">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          addFiles(e.dataTransfer?.files);
        }}
        className={`rounded-2xl border-2 border-dashed transition cursor-pointer text-center ${
          compact ? "px-4 py-4" : "px-5 py-6"
        } ${
          dragging
            ? "border-[#7c3aed] bg-[#efe9fd]/80"
            : "border-[#d9ccf8] bg-[#fbfaf6] hover:border-[#7c3aed] hover:bg-[#efe9fd]/40"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <div className="flex flex-col items-center gap-1.5">
          <div className="w-10 h-10 rounded-xl bg-[#efe9fd] text-[#7c3aed] flex items-center justify-center">
            <ImagePlus className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-[#1c1926]">
            Drop up to {maxFiles} whiteboard or notebook photos
          </p>
          <p className="text-xs text-[#686274]">
            PNG, JPG, WebP · up to 10 MB each · {files.length}/{maxFiles} added
          </p>
        </div>
      </div>

      {localError && (
        <div className="flex items-center gap-2 rounded-xl bg-[#fef2f2] border border-[#fecaca] px-3 py-2 text-xs text-[#991b1b]">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{localError}</span>
        </div>
      )}

      {files.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {files.map((file, idx) => (
            <div
              key={`${file.name}-${idx}`}
              className="flex items-center justify-between gap-2 rounded-xl bg-[#efe9fd]/60 border border-[#d9ccf8] px-3 py-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-[#7c3aed] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#1c1926] truncate">{file.name}</p>
                  <p className="text-[11px] text-[#686274]">
                    Photo {idx + 1} · {(file.size / 1024).toFixed(1)} KB
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  removeAt(idx);
                }}
                aria-label={`Remove ${file.name}`}
                className="p-1 rounded-lg text-[#686274] hover:text-[#991b1b] hover:bg-white/80"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
