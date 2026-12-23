/**
 * Wave 4A: Study Arcade Engine (Speed Match, 2048 Quiz, Jeo-Party!)
 */

export const ARCADE_GAMES = [
  {
    id: "speed_match",
    title: "Speed Match",
    badge: "Timed Recall",
    desc: "Match prompt and answer tiles as fast as possible to build combos.",
  },
  {
    id: "quiz_2048",
    title: "2048 Quiz",
    badge: "Tile Merge",
    desc: "Answer rapid-fire questions correctly to merge tiles toward 2048.",
  },
  {
    id: "jeo_party",
    title: "Jeo-Party!",
    badge: "Quiz Board",
    desc: "Pick topic categories and point tiers ($100–$400) to dominate the board.",
  },
];

export const FALLBACK_ARCADE_CARDS = [
  { id: "fb-1", front: "Big-O of Binary Search", back: "O(log n)", topic: "Algorithms" },
  { id: "fb-2", front: "Powerhouse of the eukaryotic cell", back: "Mitochondria", topic: "Biology" },
  { id: "fb-3", front: "SN2 stereochemical outcome", back: "100% Walden inversion", topic: "Organic Chem" },
  { id: "fb-4", front: "Derivative of sin(x)", back: "cos(x)", topic: "Calculus" },
  { id: "fb-5", front: "FIFO data structure", back: "Queue", topic: "Algorithms" },
  { id: "fb-6", front: "Site of glycolysis", back: "Cytosol", topic: "Biology" },
  { id: "fb-7", front: "Ideal Gas Law", back: "PV = nRT", topic: "Chemistry" },
  { id: "fb-8", front: "Price elasticity > 1 means", back: "Elastic demand", topic: "Economics" },
  { id: "fb-9", front: "LIFO data structure", back: "Stack", topic: "Algorithms" },
  { id: "fb-10", front: "Enzyme that unwinds DNA", back: "Helicase", topic: "Biology" },
  { id: "fb-11", front: "Derivative of ln(x)", back: "1 / x", topic: "Calculus" },
  { id: "fb-12", front: "HTTP 409 status meaning", back: "Conflict", topic: "Systems" },
];

export function collectArcadePool(decks = []) {
  const pool = [];
  for (const d of decks || []) {
    for (const c of d.cards || []) {
      if (c.front && c.back) {
        pool.push({
          id: c.id || `card-${pool.length}`,
          front: String(c.front),
          back: String(c.back),
          topic: c.topic || d.course || d.title || "General",
        });
      }
    }
  }
  return pool.length >= 4 ? pool : FALLBACK_ARCADE_CARDS;
}

export function buildSpeedMatchPairs(decks = [], count = 6) {
  const pool = collectArcadePool(decks).slice(0, Math.max(3, Math.min(8, count)));
  const prompts = pool.map((c) => ({ key: `p-${c.id}`, pairId: c.id, side: "front", text: c.front }));
  const answers = [...pool]
    .reverse()
    .map((c) => ({ key: `a-${c.id}`, pairId: c.id, side: "back", text: c.back }));
  return { prompts, answers, totalPairs: pool.length };
}

export function build2048Round(decks = [], roundIndex = 0) {
  const pool = collectArcadePool(decks);
  const target = pool[roundIndex % pool.length];
  const distractors = pool
    .filter((c) => c.id !== target.id)
    .slice(0, 3)
    .map((c) => c.back);
  const options = [target.back, ...distractors];
  const shift = roundIndex % options.length;
  const rotated = [...options.slice(shift), ...options.slice(0, shift)];
  return {
    id: target.id,
    topic: target.topic,
    prompt: target.front,
    correctAnswer: target.back,
    options: rotated,
  };
}

export function buildJeoPartyBoard(decks = []) {
  const pool = collectArcadePool(decks);
  const byTopic = new Map();
  for (const c of pool) {
    const t = c.topic || "General";
    if (!byTopic.has(t)) byTopic.set(t, []);
    byTopic.get(t).push(c);
  }
  const categories = Array.from(byTopic.entries())
    .slice(0, 3)
    .map(([name, cards]) => ({
      name,
      clues: [100, 200, 300].map((points, idx) => {
        const card = cards[idx % cards.length];
        return {
          id: `${name}-${points}-${idx}`,
          points,
          prompt: card.front,
          answer: card.back,
          topic: name,
        };
      }),
    }));
  return categories;
}

export function computeArcadeXp(score = 0, streak = 0) {
  return Math.max(10, Math.round(Number(score || 0) * 0.25 + Number(streak || 0) * 5));
}
