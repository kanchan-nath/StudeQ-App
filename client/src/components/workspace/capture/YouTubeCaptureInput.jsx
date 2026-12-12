import React, { useMemo } from 'react';
import { Youtube, Link2, CheckCircle2, AlertCircle, X } from 'lucide-react';

const ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
]);

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function extractYouTubeId(rawUrl = '') {
  const input = String(rawUrl || '').trim();
  if (!input) return null;
  try {
    const normalized = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_HOSTS.has(host)) return null;

    let candidate = null;
    if (host === 'youtu.be' || host === 'www.youtu.be') {
      candidate = parsed.pathname.split('/').filter(Boolean)[0] || null;
    } else if (parsed.pathname === '/watch') {
      candidate = parsed.searchParams.get('v');
    } else {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (['shorts', 'embed', 'live', 'v'].includes(parts[0]) && parts[1]) {
        candidate = parts[1];
      }
    }
    return candidate && VIDEO_ID_RE.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export default function YouTubeCaptureInput({
  value = '',
  onChange,
  disabled = false,
  compact = false,
}) {
  const videoId = useMemo(() => extractYouTubeId(value), [value]);
  const hasInput = Boolean(value.trim());
  const isInvalid = hasInput && !videoId;

  return (
    <div className="space-y-3">
      <div className="relative">
        <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#686274]">
          <Link2 className="h-4 w-4" />
        </div>
        <input
          type="url"
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          disabled={disabled}
          placeholder="Paste YouTube URL (youtube.com/watch?v=..., youtu.be/..., or /shorts/...)"
          className={`w-full rounded-xl border bg-[#fbfaf6] pl-10 pr-10 py-3 text-sm text-[#1c1926] placeholder:text-[#686274]/70 focus:outline-none focus:ring-2 transition-colors ${
            isInvalid
              ? 'border-[#b91c1c]/60 focus:border-[#b91c1c] focus:ring-[#b91c1c]/15'
              : videoId
                ? 'border-[#7c3aed]/50 focus:border-[#7c3aed] focus:ring-[#7c3aed]/15'
                : 'border-[#e9e4d9] focus:border-[#7c3aed] focus:ring-[#7c3aed]/15'
          }`}
        />
        {hasInput && !disabled && (
          <button
            type="button"
            onClick={() => onChange?.('')}
            aria-label="Clear YouTube URL"
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#686274] hover:bg-[#efe9fd] hover:text-[#6d28d9] transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {isInvalid && (
        <div className="flex items-center gap-2 rounded-xl border border-[#b91c1c]/20 bg-[#fef2f2] px-3 py-2 text-xs text-[#b91c1c]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>Enter a valid YouTube link with captions enabled.</span>
        </div>
      )}

      {videoId && (
        <div className="flex items-center gap-3 rounded-xl border border-[#d9ccf8] bg-[#efe9fd]/45 p-2.5">
          <img
            src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
            alt="YouTube lecture thumbnail"
            className={`${compact ? 'h-12 w-20' : 'h-14 w-24'} shrink-0 rounded-lg object-cover border border-[#e9e4d9] bg-[#1c1926]`}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#5b21b6]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>YouTube lecture detected</span>
            </div>
            <p className="mt-0.5 truncate font-mono text-[11px] text-[#686274]">
              ID: {videoId} · Captions extracted with [MM:SS] citations
            </p>
          </div>
          <div className="hidden sm:flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#ffffff] border border-[#d9ccf8] text-[#7c3aed]">
            <Youtube className="h-4 w-4" />
          </div>
        </div>
      )}
    </div>
  );
}
