import { useState, useMemo } from "react";
import { BookOpen, CopyPlus, CheckCircle2, Search } from "lucide-react";
import {
  CATALOG_SUBJECTS,
  CATALOG_ITEMS,
  filterCatalogItems,
} from "../../lib/studyCatalog.js";

export default function CuratedCatalogPanel({ onClonePack }) {
  const [subject, setSubject] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [clonedIds, setClonedIds] = useState([]);

  const visibleItems = useMemo(
    () => filterCatalogItems(CATALOG_ITEMS, { subject, type: typeFilter, query }),
    [subject, typeFilter, query]
  );

  const handleClone = async (item) => {
    await onClonePack?.(item);
    setClonedIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
  };

  return (
    <section
      aria-label="Curated Study Catalog"
      className="card-paper p-5 md:p-6 space-y-4 border-[#d9ccf8]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-code-mono uppercase tracking-wider text-[#7c3aed]">
            PRE-GENERATED STUDY LIBRARY
          </span>
          <h2 className="font-display-serif text-xl font-semibold text-[#1c1926] inline-flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#7c3aed]" />
            Curated Notes &amp; Question Banks
          </h2>
        </div>

        <div className="inline-flex bg-[#f3efe6] p-1 rounded-xl gap-1">
          {["All", "Note Pack", "Question Bank"].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                typeFilter === t ? "bg-white text-[#7c3aed]" : "text-[#3e3a47]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-[#686274] absolute left-3 top-2.5" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search curated packs..."
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CATALOG_SUBJECTS.map((subj) => (
            <button
              key={subj}
              type="button"
              onClick={() => setSubject(subj)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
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

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {visibleItems.map((item) => {
          const cloned = clonedIds.includes(item.id);
          return (
            <div
              key={item.id}
              className="p-4 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[10px] font-code-mono">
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

              <button
                type="button"
                onClick={() => handleClone(item)}
                className={`w-full py-2 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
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
                ) : (
                  <>
                    <CopyPlus className="w-3.5 h-3.5" />
                    Clone to My Workspace
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
