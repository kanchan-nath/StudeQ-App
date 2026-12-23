/**
 * Anki TSV/CSV & Quizlet Import/Export Parser & Serializer (Wave 2A)
 */

const parseCsvLine = (line) => {
  const cells = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
};

export function parseAnkiTsv(text = "") {
  const lines = String(text || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));

  const cards = [];
  for (const line of lines) {
    const cols = line.includes("\t") ? line.split("\t").map((s) => s.trim()) : parseCsvLine(line);
    const front = String(cols[0] || "").trim();
    const back = String(cols[1] || "").trim();
    if (!front || !back) continue;
    if (front.toLowerCase() === "front" && back.toLowerCase() === "back") continue;
    const rawTags = String(cols[2] || "").trim();
    const tags = rawTags ? rawTags.split(/[\s,]+/).filter(Boolean) : [];
    const hint = String(cols[3] || "").trim();
    cards.push({
      front,
      back,
      topic: tags[0] || "Anki Import",
      tags,
      hint,
      cardType: /\[\[.+?\]\]/.test(front) ? "cloze" : "standard",
    });
  }
  return cards;
}

export function parseQuizletText(
  text = "",
  { termDelimiter = "\t", cardDelimiter = "\n" } = {}
) {
  const raw = String(text || "").replace(/\r\n/g, "\n").trim();
  if (!raw) return [];
  const effectiveTermDelim =
    termDelimiter === "\\t" ? "\t" : termDelimiter || "\t";
  const effectiveCardDelim =
    cardDelimiter === "\\n" ? "\n" : cardDelimiter || "\n";

  const chunks = raw
    .split(effectiveCardDelim)
    .map((c) => c.trim())
    .filter(Boolean);

  const cards = [];
  for (const chunk of chunks) {
    let idx = chunk.indexOf(effectiveTermDelim);
    let delimLen = effectiveTermDelim.length;
    if (idx === -1 && effectiveTermDelim === "\t") {
      // Friendly fallback for "Term - Definition" or "Term,Definition"
      const dashIdx = chunk.indexOf(" - ");
      if (dashIdx !== -1) {
        idx = dashIdx;
        delimLen = 3;
      }
    }
    if (idx === -1) continue;
    const front = chunk.slice(0, idx).trim();
    const back = chunk.slice(idx + delimLen).trim();
    if (!front || !back) continue;
    cards.push({
      front,
      back,
      topic: "Quizlet Import",
      tags: ["quizlet"],
      hint: "",
      cardType: "standard",
    });
  }
  return cards;
}

export function parseImportText(
  text = "",
  { format = "anki_tsv", termDelimiter = "\t", cardDelimiter = "\n" } = {}
) {
  if (format === "quizlet") {
    return parseQuizletText(text, { termDelimiter, cardDelimiter });
  }
  return parseAnkiTsv(text);
}

export function exportAnkiTsv(deck) {
  const header = "#separator:tab\n#html:false\n#columns:Front\tBack\tTags\tHint";
  const rows = (deck?.cards || []).map((c) => {
    const clean = (v) => String(v || "").replace(/[\t\r\n]+/g, " ").trim();
    const tags = Array.isArray(c.tags) && c.tags.length ? c.tags.join(" ") : clean(c.topic || deck?.course || "");
    return [clean(c.front), clean(c.back), tags, clean(c.hint)].join("\t");
  });
  return [header, ...rows].join("\n");
}

export function exportQuizletText(deck, { termDelimiter = "\t", cardDelimiter = "\n" } = {}) {
  return (deck?.cards || [])
    .map((c) => {
      const f = String(c.front || "").replace(/[\r\n]+/g, " ").trim();
      const b = String(c.back || "").replace(/[\r\n]+/g, " ").trim();
      return `${f}${termDelimiter}${b}`;
    })
    .join(cardDelimiter);
}
