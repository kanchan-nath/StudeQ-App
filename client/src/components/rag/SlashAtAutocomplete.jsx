import { useMemo } from "react";
import { Command, FileText } from "lucide-react";
import { getAutocompleteContext } from "../../lib/tutorCommands.js";

export default function SlashAtAutocomplete({ value = "", docs = [], onSelect }) {
  const ctx = useMemo(() => getAutocompleteContext(value, docs), [value, docs]);

  if (!ctx.mode || ctx.items.length === 0) return null;

  return (
    <div
      role="listbox"
      aria-label={ctx.mode === "slash" ? "Slash command suggestions" : "Document reference suggestions"}
      className="rounded-xl bg-white border border-[#d9ccf8] shadow-md p-2 space-y-1 max-h-48 overflow-y-auto"
    >
      <p className="px-2 py-0.5 text-[10px] font-code-mono uppercase text-[#7c3aed]">
        {ctx.mode === "slash" ? "Study Commands (/)" : "Reference a Notebook (@)"}
      </p>
      {ctx.mode === "slash"
        ? ctx.items.map((item) => (
            <button
              key={item.command}
              type="button"
              role="option"
              aria-selected={false}
              onClick={() => onSelect?.(`${item.command} `)}
              className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[#efe9fd]/60 flex items-center justify-between gap-2 text-xs"
            >
              <span className="font-code-mono font-semibold text-[#5b21b6] inline-flex items-center gap-1.5">
                <Command className="w-3 h-3" />
                {item.command}
              </span>
              <span className="text-[11px] text-[#686274] truncate">{item.desc}</span>
            </button>
          ))
        : ctx.items.map((doc) => (
            <button
              key={doc.id}
              type="button"
              role="option"
              aria-selected={false}
              onClick={() => {
                const replaced = String(value).replace(/@([a-zA-Z0-9_.-]*)$/, `@${doc.slug} `);
                onSelect?.(replaced);
              }}
              className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[#efe9fd]/60 flex items-center justify-between gap-2 text-xs"
            >
              <span className="font-semibold text-[#1c1926] inline-flex items-center gap-1.5 truncate">
                <FileText className="w-3 h-3 text-[#7c3aed] shrink-0" />
                {doc.title}
              </span>
              <span className="text-[10px] font-code-mono text-[#686274]">@{doc.slug}</span>
            </button>
          ))}
    </div>
  );
}
