import { useState, useMemo } from "react";
import { BookOpen, CopyPlus, CheckCircle2, Search, ExternalLink } from "lucide-react";
import {
  CATALOG_SUBJECTS,
  CATALOG_ITEMS,
  filterCatalogItems,
} from "../../lib/studyCatalog.js";

export default function CuratedCatalogPanel({ onClonePack, onOpenCloned }) {
  const [subject, setSubject] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [clonedById, setClonedById] = useState({});
  const [cloningId, setCloningId] = useState(null);
  const [cloneError, setCloneError] = useState("");

  const visibleItems = useMemo(
    () => filterCatalogItems(CATALOG_ITEMS, { subject, type: typeFilter, query }),
    [subject, typeFilter, query]
  );

  const handleClone = async (item) => {
    if (cloningId) return;
    setCloneError("");
    setCloningId(item.id);
    try {
      const res = await onClonePack?.(item);
      if (res === false || res === null || res?.ok === false || res?.error) {
        setCloneError(res?.error || `Could not clone "${item.title}". Please try again.`);
        return;
      }
      setClonedById((prev) => ({
        ...prev,
        [item.id]: {
          kind: res?.kind || (item.type === "Note Pack" ? "note" : "deck"),
          route: res?.route || null,
        },
      }));
    } catch (err) {
      setCloneError(err?.message || `Could not clone "${item.title}". Please try again.`);
    } finally {
      setCloningId(null);
    }
  };

  return (
    <section
      aria-label="Curated Study Catalog"
      className="card-paper p-4 sm:p-5 md:p-6 space-y-4 border-[#d9ccf8]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <span className="block text-[11px] font-code-mono uppercase tracking-wider text-[#7c3aed]">
            PRE-GENERATED STUDY LIBRARY
          </span>
          <h2 className="font-display-serif text-xl font-semibold text-[#1c1926] flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#7c3aed] shrink-0" />
            <span>Curated Notes &amp; Question Banks</span>
          </h2>
        </div>

        <div className="inline-flex flex-wrap bg-[#f3efe6] p-1 rounded-xl gap-1" role="group" aria-label="Filter catalog by type">
          {["All", "Note Pack", "Question Bank"].map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={typeFilter === t}
              onClick={() => setTypeFilter(t)}
              className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                typeFilter === t ? "bg-white text-[#7c3aed] shadow-xs" : "text-[#3e3a47]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
        <div className="relative w-full sm:flex-1 sm:min-w-[200px] sm:max-w-sm">
          <Search className="w-3.5 h-3.5 text-[#686274] absolute left-3 top-3" />
          <input
            type="search"
            value={query}
            aria-label="Search curated packs"
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search curated packs..."
            className="w-full min-h-[36px] pl-8 pr-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs text-[#1c1926]"
          />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter catalog by subject">
          {CATALOG_SUBJECTS.map((subj) => (
            <button
              key={subj}
              type="button"
              aria-pressed={subject === subj}
              onClick={() => setSubject(subj)}
              className={`min-h-[30px] px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                subject === subj
                  ? "bg-[#7c3aed] text-white border-[#7c3aed]"
                  : "bg-white text-[#3e3a47] border-[#e9e4d9] hover:border-[#7c3aed]"
              }`}
            >
              {subj}
            </button>
          ))}
        </div>
      </div>

      {cloneError && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
        >
          {cloneError}
        </div>
      )}

      {visibleItems.length === 0 ? (
        <div className="p-6 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] text-center space-y-2.5">
          <p className="font-display-serif text-base font-semibold text-[#1c1926]">
            No curated packs match your filters
          </p>
          <p className="text-xs text-[#686274]">
            Try clearing your search or switching subject/type tabs.
          </p>
          <button
            type="button"
            onClick={() => {
              setSubject("All");
              setTypeFilter("All");
              setQuery("");
            }}
            className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold text-[#7c3aed] hover:border-[#7c3aed]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {visibleItems.map((item) => {
            const cloned = clonedById[item.id];
            const isCloning = cloningId === item.id;
            return (
              <div
                key={item.id}
                className="p-4 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-code-mono flex-wrap">
                    <span className="px-2 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] font-semibold">
                      {item.subject}
                    </span>
                    <span className="text-[#686274]">
                      {item.type} · {item.estimatedMin}m
                    </span>
                  </div>
                  <h3 className="font-display-serif text-base font-semibold text-[#1c1926]">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#686274] leading-relaxed">{item.summary}</p>
                </div>

                <div className="space-y-1.5">
                  <button
                    type="button"
                    disabled={isCloning}
                    onClick={() => handleClone(item)}
                    className={`w-full min-h-[38px] py-2 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 ${
                      cloned
                        ? "bg-[#ecfdf5] text-[#059669] border border-emerald-200"
                        : "btn-violet"
                    }`}
                  >
                    {cloned ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Added to Workspace
                      </>
                    ) : isCloning ? (
                      <span>{item.type === "Note Pack" ? "Cloning Note..." : "Cloning Deck..."}</span>
                    ) : (
                      <>
                        <CopyPlus className="w-3.5 h-3.5" />
                        Clone to My Workspace
                      </>
                    )}
                  </button>

                  {cloned?.route && typeof onOpenCloned === "function" && (
                    <button
                      type="button"
                      onClick={() => onOpenCloned(cloned.route)}
                      className="w-full min-h-[32px] py-1.5 px-3 rounded-xl bg-white border border-[#e9e4d9] text-[11px] font-semibold text-[#5b21b6] hover:border-[#7c3aed] inline-flex items-center justify-center gap-1"
                    >
                      <span>{cloned.kind === "note" ? "Open Cloned Note" : "Open Cloned Deck"}</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
