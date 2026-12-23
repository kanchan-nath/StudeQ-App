/**
 * Wave 3A: Client AI Tutor Personas, Socratic Guided Mode, /slash Commands & @doc Mentions
 */

export const TUTOR_PERSONAS = [
  { id: "mentor", label: "Warm Mentor", desc: "Clear, supportive step-by-step guidance" },
  { id: "professor", label: "Strict Professor", desc: "Rigorous, exam-grade precision & traps" },
  { id: "buddy", label: "Study Buddy", desc: "Conversational analogies & quick checks" },
  { id: "coach", label: "Exam Coach", desc: "Bullet-first mark-scheme phrasing" },
];

export const SLASH_COMMANDS = [
  { command: "/summarize", label: "Summarize", desc: "Structured takeaways from active sources" },
  { command: "/quiz", label: "Quick Quiz", desc: "3 high-yield active-recall questions" },
  { command: "/flashcards", label: "Flashcards", desc: "4 Front/Back recall pairs" },
  { command: "/explain", label: "Step-by-Step", desc: "First-principles breakdown with example" },
  { command: "/eli5", label: "ELI5 Analogy", desc: "Intuitive plain-language explanation" },
  { command: "/cheatsheet", label: "Cheat Sheet", desc: "Definitions, formulas & pitfalls" },
];

export function parseSlashCommand(input = "") {
  const trimmed = String(input || "").trim();
  const match = trimmed.match(/^(\/[a-z0-9_-]+)(?:\s+(.*))?$/i);
  if (!match) return { command: null, rest: trimmed };
  const cmd = match[1].toLowerCase();
  const valid = SLASH_COMMANDS.some((c) => c.command === cmd);
  if (!valid) return { command: null, rest: trimmed };
  return { command: cmd, rest: String(match[2] || "").trim() };
}

export function extractAtMentions(input = "") {
  const matches = String(input || "").match(/@([a-zA-Z0-9_.-]{2,64})/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1))));
}

export function getAutocompleteContext(input = "", docs = []) {
  const str = String(input || "");
  const slashMatch = str.match(/^(\/[a-z0-9_-]*)$/i);
  if (slashMatch) {
    const q = slashMatch[1].toLowerCase();
    return {
      mode: "slash",
      items: SLASH_COMMANDS.filter((c) => c.command.startsWith(q)),
    };
  }

  const atMatch = str.match(/(?:^|\s)@([a-zA-Z0-9_.-]*)$/);
  if (atMatch) {
    const q = atMatch[1].toLowerCase();
    const items = (docs || [])
      .map((d) => ({
        id: d.id,
        title: d.title || "Untitled",
        slug: String(d.title || "doc")
          .replace(/[^a-zA-Z0-9]+/g, "_")
          .replace(/^_|_$/g, "")
          .slice(0, 32),
      }))
      .filter((d) => !q || d.title.toLowerCase().includes(q) || d.slug.toLowerCase().includes(q))
      .slice(0, 6);
    return { mode: "at", items };
  }

  return { mode: null, items: [] };
}

export function applyTutorCommandPrefix({
  query = "",
  persona = "mentor",
  guidedMode = false,
} = {}) {
  const clean = String(query || "").trim();
  if (!clean) return "";
  const badges = [];
  if (persona && persona !== "mentor") badges.push(`[Persona: ${persona}]`);
  if (guidedMode) badges.push("[Socratic Guided Mode]");
  return badges.length ? `${badges.join(" ")} ${clean}` : clean;
}
