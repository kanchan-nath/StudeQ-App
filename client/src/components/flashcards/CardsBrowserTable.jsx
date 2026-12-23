import { useState, useMemo } from "react";
import {
  Search,
  CheckSquare,
  Square,
  Trash2,
  PauseCircle,
  PlayCircle,
  Flag,
  Tag,
  Star,
} from "lucide-react";
import {
  CARD_STATUS_FILTERS,
  filterCardsByStatus,
  computeStatusCounts,
  getCardStatusBadges,
} from "../../lib/flashcardStatus.js";

const BADGE_STYLES = {
  rose: "bg-rose-50 text-rose-700 border-rose-200",
  amber: "bg-[#fffbeb] text-[#d97706] border-amber-200",
  violet: "bg-[#efe9fd] text-[#5b21b6] border-[#d9ccf8]",
  emerald: "bg-[#ecfdf5] text-[#059669] border-emerald-200",
  neutral: "bg-[#f3efe6] text-[#686274] border-[#e9e4d9]",
};

export default function CardsBrowserTable({
  deck,
  onBulkAction,
  onToggleStar,
}) {
  const cards = useMemo(() => deck?.cards || [], [deck]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [tagInput, setTagInput] = useState("");
  const [busy, setBusy] = useState(false);

  const statusCounts = useMemo(() => computeStatusCounts(cards), [cards]);

  const visibleCards = useMemo(() => {
    const byStatus = filterCardsByStatus(cards, statusFilter);
    const q = search.trim().toLowerCase();
    if (!q) return byStatus;
    return byStatus.filter((c) => {
      const hay = `${c.front} ${c.back} ${c.topic || ""} ${(c.tags || []).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [cards, statusFilter, search]);

  const allVisibleSelected =
    visibleCards.length > 0 && visibleCards.every((c) => selectedIds.includes(c.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleCards.map((c) => c.id));
    }
  };

  const toggleSelect = (cardId) => {
    setSelectedIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
    );
  };

  const runBulk = async (action, extra = {}) => {
    if (!selectedIds.length || !onBulkAction) return;
    setBusy(true);
    try {
      await onBulkAction(deck.id, { cardIds: selectedIds, action, ...extra });
      if (action === "delete") setSelectedIds([]);
      if (action === "tag_add") setTagInput("");
    } finally {
      setBusy(false);
    }
  };

  if (!deck) return null;

  return (
    <section
      aria-label="RemNote-style Cards Browser"
      className="card-paper p-5 space-y-4 border-[#d9ccf8]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-code-mono uppercase tracking-wider text-[#7c3aed]">
            CARDS BROWSER TABLE · {deck.title}
          </span>
          <h3 className="font-display-serif text-lg font-semibold text-[#1c1926]">
            Inspect, Filter &amp; Bulk Manage ({visibleCards.length} of {cards.length})
          </h3>
        </div>
        <div className="relative min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-[#686274] absolute left-3 top-2.5" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search front, back, or tag..."
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs text-[#1c1926]"
          />
        </div>
      </div>

      {/* 11 Status Filter Pills */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Card status filters">
        {CARD_STATUS_FILTERS.map((f) => {
          const active = statusFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={active}
              onClick={() => setStatusFilter(f.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                active
                  ? "bg-[#7c3aed] text-white border-[#7c3aed]"
                  : "bg-[#fbfaf6] text-[#3e3a47] border-[#e9e4d9] hover:border-[#7c3aed]"
              }`}
            >
              {f.label} ({statusCounts[f.id] || 0})
            </button>
          );
        })}
      </div>

      {/* Bulk Action Toolbar */}
      {selectedIds.length > 0 && (
        <div
          role="toolbar"
          aria-label="Bulk card actions"
          className="p-3 rounded-xl bg-[#efe9fd] border border-[#d9ccf8] flex flex-wrap items-center justify-between gap-2"
        >
          <span className="text-xs font-semibold text-[#5b21b6]">
            {selectedIds.length} card{selectedIds.length === 1 ? "" : "s"} selected
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => runBulk("disable")}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-[#e9e4d9] text-[11px] font-semibold text-[#1c1926] inline-flex items-center gap-1 hover:border-[#7c3aed]"
            >
              <PauseCircle className="w-3.5 h-3.5 text-[#686274]" />
              Disable
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => runBulk("enable")}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-[#e9e4d9] text-[11px] font-semibold text-[#1c1926] inline-flex items-center gap-1 hover:border-[#7c3aed]"
            >
              <PlayCircle className="w-3.5 h-3.5 text-[#059669]" />
              Enable
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => runBulk("set_edit_later")}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-[#e9e4d9] text-[11px] font-semibold text-[#d97706] inline-flex items-center gap-1"
            >
              <Flag className="w-3.5 h-3.5" />
              Edit Later
            </button>
            <div className="inline-flex items-center gap-1">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                placeholder="Tag..."
                aria-label="Bulk tag name"
                className="w-24 px-2 py-1 rounded-lg border border-[#d9ccf8] bg-white text-[11px]"
              />
              <button
                type="button"
                disabled={busy || !tagInput.trim()}
                onClick={() => runBulk("tag_add", { tag: tagInput.trim() })}
                className="px-2.5 py-1.5 rounded-lg bg-[#7c3aed] text-white text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Tag className="w-3 h-3" />
                Add Tag
              </button>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => runBulk("delete")}
              className="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700 inline-flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-[#e9e4d9]">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#fbfaf6] border-b border-[#e9e4d9] text-[#686274] font-code-mono uppercase text-[10px]">
              <th className="p-2.5 w-8">
                <button
                  type="button"
                  aria-label="Select all visible cards"
                  onClick={toggleSelectAll}
                  className="text-[#7c3aed]"
                >
                  {allVisibleSelected ? (
                    <CheckSquare className="w-4 h-4" />
                  ) : (
                    <Square className="w-4 h-4" />
                  )}
                </button>
              </th>
              <th className="p-2.5">Front</th>
              <th className="p-2.5">Back</th>
              <th className="p-2.5">Status</th>
              <th className="p-2.5">Stats</th>
              <th className="p-2.5 w-10">Star</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e9e4d9] bg-white">
            {visibleCards.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-[#686274]">
                  No cards match this filter.
                </td>
              </tr>
            ) : (
              visibleCards.map((card) => {
                const isSelected = selectedIds.includes(card.id);
                const badges = getCardStatusBadges(card);
                return (
                  <tr
                    key={card.id}
                    className={isSelected ? "bg-[#efe9fd]/35" : "hover:bg-[#fbfaf6]"}
                  >
                    <td className="p-2.5 align-top">
                      <button
                        type="button"
                        aria-label={`Select card ${card.front}`}
                        onClick={() => toggleSelect(card.id)}
                        className="text-[#7c3aed]"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4" />
                        ) : (
                          <Square className="w-4 h-4 text-[#686274]" />
                        )}
                      </button>
                    </td>
                    <td className="p-2.5 align-top font-semibold text-[#1c1926] max-w-xs">
                      <p className={card.disabled ? "line-through opacity-60" : ""}>{card.front}</p>
                      {(card.tags || []).length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {card.tags.map((t) => (
                            <span
                              key={t}
                              className="px-1.5 py-0.5 rounded bg-[#f3efe6] text-[#686274] text-[10px]"
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="p-2.5 align-top text-[#3e3a47] max-w-xs">{card.back}</td>
                    <td className="p-2.5 align-top">
                      <div className="flex flex-wrap gap-1">
                        {badges.map((b) => (
                          <span
                            key={b.id}
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                              BADGE_STYLES[b.tone] || BADGE_STYLES.neutral
                            }`}
                          >
                            {b.label}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="p-2.5 align-top font-code-mono text-[11px] text-[#686274] whitespace-nowrap">
                      {Number(card.reps || 0)}r · {Number(card.lapses || 0)}L · {Number(card.intervalDays || 0)}d
                    </td>
                    <td className="p-2.5 align-top">
                      <button
                        type="button"
                        aria-label={card.starred ? `Unstar ${card.front}` : `Star ${card.front}`}
                        onClick={() => onToggleStar?.(deck.id, card.id, !card.starred)}
                        className={card.starred ? "text-[#d97706]" : "text-[#686274]"}
                      >
                        <Star className={`w-3.5 h-3.5 ${card.starred ? "fill-current" : ""}`} />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
