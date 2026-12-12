import React from 'react';
import { Sparkles, BookOpen, GraduationCap, Compass } from 'lucide-react';

const DEPTH_OPTIONS = [
  {
    id: 'overview',
    label: 'Overview',
    hint: 'Quick mental model',
    icon: Compass,
  },
  {
    id: 'standard',
    label: 'Standard',
    hint: 'Balanced Cornell notes',
    icon: BookOpen,
  },
  {
    id: 'exam-deep',
    label: 'Exam Deep',
    hint: 'Derivations & exam traps',
    icon: GraduationCap,
  },
];

export default function TopicCaptureInput({
  topic = '',
  onTopicChange,
  depth = 'standard',
  onDepthChange,
  focusNotes = '',
  onFocusNotesChange,
  disabled = false,
  compact = false,
}) {
  return (
    <div className="space-y-3">
      <div className="relative">
        <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7c3aed]">
          <Sparkles className="h-4 w-4" />
        </div>
        <input
          type="text"
          maxLength={300}
          value={topic}
          onChange={(e) => onTopicChange?.(e.target.value)}
          disabled={disabled}
          placeholder="What topic do you want to master? (e.g., Dijkstra's Algorithm, Krebs Cycle)"
          className="w-full rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] pl-10 pr-4 py-3 text-sm text-[#1c1926] placeholder:text-[#686274]/70 focus:border-[#7c3aed] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/15 transition-colors"
        />
      </div>

      <div>
        <p className="mb-1.5 text-[11px] font-mono uppercase tracking-wider text-[#686274]">
          Study Depth
        </p>
        <div className="grid grid-cols-3 gap-2">
          {DEPTH_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = depth === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() => onDepthChange?.(opt.id)}
                className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors ${
                  active
                    ? 'border-[#7c3aed] bg-[#efe9fd] text-[#5b21b6]'
                    : 'border-[#e9e4d9] bg-[#ffffff] text-[#3e3a47] hover:border-[#d9ccf8] hover:bg-[#fbfaf6]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{opt.label}</span>
                </div>
                {!compact && (
                  <span className="mt-0.5 text-[11px] text-[#686274]">{opt.hint}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <textarea
          rows={compact ? 2 : 3}
          maxLength={1000}
          value={focusNotes}
          onChange={(e) => onFocusNotesChange?.(e.target.value)}
          disabled={disabled}
          placeholder="Optional syllabus focus or exam goals (e.g., emphasize complexity proofs, real-world clinical cases)..."
          className="w-full resize-none rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] px-3.5 py-2.5 text-xs leading-relaxed text-[#1c1926] placeholder:text-[#686274]/70 focus:border-[#7c3aed] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/15 transition-colors"
        />
      </div>
    </div>
  );
}
