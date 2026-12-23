import { Sparkles, GraduationCap, Compass } from "lucide-react";
import { TUTOR_PERSONAS, SLASH_COMMANDS } from "../../lib/tutorCommands.js";

export default function TutorControlsBar({
  persona = "mentor",
  onPersonaChange,
  guidedMode = false,
  onToggleGuidedMode,
  onInsertSlashCommand,
}) {
  return (
    <div
      aria-label="AI Tutor Controls"
      className="p-3 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-code-mono uppercase text-[#686274] inline-flex items-center gap-1 mr-1">
            <GraduationCap className="w-3.5 h-3.5 text-[#7c3aed]" />
            Persona:
          </span>
          {TUTOR_PERSONAS.map((p) => {
            const active = persona === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                title={p.desc}
                onClick={() => onPersonaChange?.(p.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                  active
                    ? "bg-[#7c3aed] text-white border-[#7c3aed]"
                    : "bg-white text-[#3e3a47] border-[#e9e4d9] hover:border-[#7c3aed]"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          aria-pressed={guidedMode}
          onClick={() => onToggleGuidedMode?.(!guidedMode)}
          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border inline-flex items-center gap-1 transition-colors ${
            guidedMode
              ? "bg-[#ecfdf5] text-[#059669] border-emerald-200"
              : "bg-white text-[#686274] border-[#e9e4d9] hover:border-[#7c3aed]"
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          {guidedMode ? "Socratic Guided: ON" : "Socratic Guided: OFF"}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-code-mono uppercase text-[#686274] inline-flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-[#7c3aed]" />
          Commands:
        </span>
        {SLASH_COMMANDS.map((cmd) => (
          <button
            key={cmd.command}
            type="button"
            title={cmd.desc}
            onClick={() => onInsertSlashCommand?.(`${cmd.command} `)}
            className="px-2 py-0.5 rounded-md bg-[#efe9fd]/70 text-[#5b21b6] text-[11px] font-code-mono font-semibold hover:bg-[#efe9fd]"
          >
            {cmd.command}
          </button>
        ))}
      </div>
    </div>
  );
}
