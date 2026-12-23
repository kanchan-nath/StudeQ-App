import { useState, useMemo } from "react";
import { X, Upload, Download } from "lucide-react";
import {
  parseImportText,
  exportAnkiTsv,
  exportQuizletText,
} from "../../lib/flashcardImportExport.js";

export default function ImportExportModal({
  open,
  onClose,
  onImportDeck,
  activeDeck = null,
  activeCourse = "General",
}) {
  const [tab, setTab] = useState("import"); // import | export
  const [format, setFormat] = useState("anki_tsv"); // anki_tsv | quizlet | csv
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [termDelimiter, setTermDelimiter] = useState("\\t");
  const [cardDelimiter, setCardDelimiter] = useState("\\n");
  const [error, setError] = useState("");
  const [exportCopied, setExportCopied] = useState(false);

  const previewCards = useMemo(
    () => parseImportText(content, { format, termDelimiter, cardDelimiter }),
    [content, format, termDelimiter, cardDelimiter]
  );

  const exportOutput = useMemo(() => {
    if (!activeDeck) return "";
    return format === "quizlet"
      ? exportQuizletText(activeDeck)
      : exportAnkiTsv(activeDeck);
  }, [activeDeck, format]);

  if (!open) return null;

  const handleImportSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (previewCards.length === 0) {
      setError("Could not parse any cards. Check your delimiter or paste Front/Back lines.");
      return;
    }
    await onImportDeck?.({
      title: title.trim() || `${format === "quizlet" ? "Quizlet" : "Anki"} Imported Deck`,
      course: activeCourse,
      format,
      content,
      termDelimiter,
      cardDelimiter,
      cards: previewCards,
    });
    setTitle("");
    setContent("");
    onClose?.();
  };

  const handleDownloadExport = () => {
    if (!exportOutput) return;
    const ext = format === "quizlet" ? "txt" : "tsv";
    const blob = new Blob([exportOutput], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(activeDeck?.title || "studeq-deck").replace(/[^a-z0-9-_]+/gi, "_")}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Anki and Quizlet Import Export"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c1926]/45 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-xl bg-white border border-[#e9e4d9] rounded-2xl shadow-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[11px] font-code-mono uppercase text-[#7c3aed]">
              ANKI &amp; QUIZLET BRIDGE
            </span>
            <h3 className="font-display-serif text-xl font-semibold text-[#1c1926]">
              Import &amp; Export Flashcards
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close import export modal"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#686274] hover:bg-[#f3efe6]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="inline-flex bg-[#f3efe6] p-1 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => setTab("import")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
              tab === "import" ? "bg-white text-[#7c3aed]" : "text-[#3e3a47]"
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Import
          </button>
          <button
            type="button"
            onClick={() => setTab("export")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
              tab === "export" ? "bg-white text-[#7c3aed]" : "text-[#3e3a47]"
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "anki_tsv", label: "Anki TSV (.txt/.tsv)" },
            { id: "quizlet", label: "Quizlet Paste" },
            { id: "csv", label: "Standard CSV" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFormat(opt.id)}
              className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                format === opt.id
                  ? "bg-[#efe9fd] text-[#5b21b6] border-[#d9ccf8]"
                  : "bg-[#fbfaf6] text-[#3e3a47] border-[#e9e4d9]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {tab === "import" ? (
          <form onSubmit={handleImportSubmit} className="space-y-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Deck Title (e.g., Anatomy Anki Deck)"
              className="w-full px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
            />
            {format === "quizlet" && (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="space-y-1">
                  <span className="text-[#686274]">Between term &amp; definition</span>
                  <input
                    type="text"
                    value={termDelimiter}
                    onChange={(e) => setTermDelimiter(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#e9e4d9] bg-[#fbfaf6] font-code-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#686274]">Between cards</span>
                  <input
                    type="text"
                    value={cardDelimiter}
                    onChange={(e) => setCardDelimiter(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#e9e4d9] bg-[#fbfaf6] font-code-mono"
                  />
                </label>
              </div>
            )}
            <textarea
              rows={5}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setError("");
              }}
              placeholder={
                format === "quizlet"
                  ? "Paste Quizlet export (Term[TAB]Definition per line or Term - Definition)"
                  : "Front\tBack\tTags\tHint\nMitosis\tNuclear division producing identical daughter cells\tbiology"
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-code-mono"
            />
            <div className="flex items-center justify-between text-xs">
              <span className="font-code-mono text-[#059669]">
                Parsed preview: {previewCards.length} card{previewCards.length === 1 ? "" : "s"}
              </span>
              {error && <span className="text-rose-600 font-medium">{error}</span>}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-[#f3efe6] text-xs font-semibold"
              >
                Cancel
              </button>
              <button type="submit" className="btn-violet px-4 py-2 text-xs">
                Import {previewCards.length > 0 ? `${previewCards.length} Cards` : "Deck"}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            {!activeDeck ? (
              <p className="text-xs text-[#686274]">Select or create a deck to export.</p>
            ) : (
              <>
                <textarea
                  readOnly
                  rows={6}
                  value={exportOutput}
                  aria-label="Exported flashcards text"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-code-mono"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard?.writeText(exportOutput).catch(() => {});
                      setExportCopied(true);
                      setTimeout(() => setExportCopied(false), 2000);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold"
                  >
                    {exportCopied ? "Copied!" : "Copy Text"}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadExport}
                    className="btn-violet px-4 py-2 text-xs"
                  >
                    Download File
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
