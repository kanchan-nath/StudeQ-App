/**
 * RemNote-style 11 Flashcard Status Filters & Badges (Wave 2A)
 * Pure helper module for CardsBrowserTable & FlashcardsStudioPage.
 */

export const CARD_STATUS_FILTERS = [
  { id: "all", label: "All Cards" },
  { id: "due", label: "Due" },
  { id: "new", label: "New" },
  { id: "enabled", label: "Enabled" },
  { id: "disabled", label: "Disabled" },
  { id: "edit_later", label: "Edit Later" },
  { id: "leech", label: "Leech" },
  { id: "struggling", label: "Struggling" },
  { id: "stale", label: "Stale" },
  { id: "practiced_today", label: "Practiced Today" },
  { id: "added_today", label: "Added Today" },
  { id: "not_yet_mastered", label: "Not Yet Mastered" },
];

const isSameDay = (dateLike, now) => {
  if (!dateLike) return false;
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
};

export function matchesCardStatus(card, filterId, now = new Date()) {
  if (!card) return false;
  const nowDate = now instanceof Date ? now : new Date(now);
  const reps = Number(card.reps || 0);
  const lapses = Number(card.lapses || 0);
  const ease = Number(card.easeFactor ?? 2.5);
  const intervalDays = Number(card.intervalDays || 0);
  const isDisabled = Boolean(card.disabled);

  switch (filterId) {
    case "all":
      return true;
    case "disabled":
      return isDisabled;
    case "enabled":
      return !isDisabled;
    case "edit_later":
      return Boolean(card.editLater);
    case "new":
      return !isDisabled && reps === 0 && !card.lastRating;
    case "leech":
      return lapses >= 4;
    case "struggling":
      return (lapses >= 2 || ease < 2.0 || card.lastRating === "again") && !isDisabled;
    case "stale": {
      if (!card.lastReviewedAt) return false;
      const diffMs = nowDate.getTime() - new Date(card.lastReviewedAt).getTime();
      return diffMs >= 30 * 24 * 60 * 60 * 1000;
    }
    case "practiced_today":
      return isSameDay(card.lastReviewedAt, nowDate);
    case "added_today":
      return isSameDay(card.createdAt, nowDate);
    case "due": {
      if (isDisabled) return false;
      if (card.dueNow === true) return true;
      if (card.dueAt) return new Date(card.dueAt).getTime() <= nowDate.getTime();
      return card.dueNow !== false;
    }
    case "not_yet_mastered":
      return !isDisabled && (intervalDays < 21 || reps < 3);
    default:
      return true;
  }
}

export function filterCardsByStatus(cards = [], filterId = "all", now = new Date()) {
  return (cards || []).filter((c) => matchesCardStatus(c, filterId, now));
}

export function computeStatusCounts(cards = [], now = new Date()) {
  const counts = {};
  for (const f of CARD_STATUS_FILTERS) {
    counts[f.id] = filterCardsByStatus(cards, f.id, now).length;
  }
  return counts;
}

export function getCardStatusBadges(card, now = new Date()) {
  const badges = [];
  if (card?.disabled) badges.push({ id: "disabled", label: "Disabled", tone: "neutral" });
  if (card?.editLater) badges.push({ id: "edit_later", label: "Edit Later", tone: "amber" });
  if (matchesCardStatus(card, "leech", now)) badges.push({ id: "leech", label: "Leech", tone: "rose" });
  else if (matchesCardStatus(card, "struggling", now)) badges.push({ id: "struggling", label: "Struggling", tone: "amber" });
  if (matchesCardStatus(card, "new", now)) badges.push({ id: "new", label: "New", tone: "violet" });
  else if (matchesCardStatus(card, "due", now)) badges.push({ id: "due", label: "Due", tone: "emerald" });
  return badges;
}
