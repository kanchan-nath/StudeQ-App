import React, { useMemo } from 'react';
import { ClipboardPaste, Trash2, AlertCircle } from 'lucide-react';

const MIN_CHARS = 20;
const MAX_CHARS = 120000;

export default function PasteCaptureInput({
  value = '',
  onChange,
  disabled = false,
  compact = false,
}) {
  const stats = useMemo(() => {
    const trimmed = value.trim();
    const chars = trimmed.length;
    const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
    return { chars, words };
  }, [value]);

  const tooShort = stats.chars > 0 && stats.chars < MIN_CHARS;
  const tooLong = value.length > MAX_CHARS;

  return (
    <div className="space-y-2.5">
      <div className="relative">
        <textarea
          rows={compact ? 4 : 6}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          disabled={disabled}
          placeholder="Paste lecture notes, textbook excerpts, research paragraphs, or markdown notes here..."
          className={`w-full resize-y rounded-2xl border bg-[#fbfaf6] p-3.5 text-sm leading-relaxed text-[#1c1926] placeholder:text-[#686274]/70 focus:outline-none focus:ring-2 transition-colors ${
            tooLong
              ? 'border-[#b91c1c]/60 focus:border-[#b91c1c] focus:ring-[#b91c1c]/15'
              : 'border-[#e9e4d9] focus:border-[#7c3aed] focus:ring-[#7c3aed]/15'
          }`}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#686274]">
        <div className="flex items-center gap-2 font-mono">
          <ClipboardPaste className="h-3.5 w-3.5 text-[#7c3aed]" />
          <span>{stats.words.toLocaleString()} words</span>
          <span>·</span>
          <span className={tooLong ? 'text-[#b91c1c] font-semibold' : ''}>
            {stats.chars.toLocaleString()} / {MAX_CHARS.toLocaleString()} chars
          </span>
        </div>

        {value.length > 0 && !disabled && (
          <button
            type="button"
            onClick={() => onChange?.('')}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[#686274] hover:bg-[#efe9fd] hover:text-[#5b21b6] transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
      </div>

      {(tooShort || tooLong) && (
        <div className="flex items-center gap-2 rounded-xl border border-[#b91c1c]/20 bg-[#fef2f2] px-3 py-2 text-xs text-[#b91c1c]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>
            {tooLong
              ? `Pasted text exceeds the ${MAX_CHARS.toLocaleString()} character limit.`
              : `Paste at least ${MIN_CHARS} characters so StudeQ can build structured notes.`}
          </span>
        </div>
      )}
    </div>
  );
}
