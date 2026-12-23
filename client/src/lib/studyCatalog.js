/**
 * Wave 4B: Curated Pre-Generated Study Notes & Question Bank Catalog
 */

export const CATALOG_SUBJECTS = [
  "All",
  "Computer Science",
  "Biology",
  "Organic Chemistry",
  "Calculus",
  "Economics",
  "Psychology",
];

export const CATALOG_ITEMS = [
  {
    id: "cat-cs-ds",
    subject: "Computer Science",
    type: "Note Pack",
    title: "Data Structures & Big-O Cheat Sheet",
    difficulty: "Intermediate",
    estimatedMin: 12,
    summary: "Complete time/space complexity table for arrays, hash maps, heaps, balanced BSTs, and graph traversals.",
    cards: [
      { front: "Average-case lookup in a Hash Table", back: "O(1) amortized time", topic: "Data Structures" },
      { front: "Worst-case time of Merge Sort", back: "O(n log n) with O(n) auxiliary space", topic: "Sorting" },
      { front: "Shortest path in unweighted graph", back: "Breadth-First Search (BFS) in O(V + E)", topic: "Graphs" },
    ],
  },
  {
    id: "cat-cs-os",
    subject: "Computer Science",
    type: "Question Bank",
    title: "Operating Systems: Deadlocks & Virtual Memory",
    difficulty: "Advanced",
    estimatedMin: 15,
    summary: "Exam-style questions on Coffman conditions, Banker's algorithm, paging, and TLB miss penalties.",
    cards: [
      { front: "Four Coffman conditions for deadlock", back: "Mutual exclusion, Hold & Wait, No preemption, Circular wait", topic: "OS" },
      { front: "Purpose of a TLB (Translation Lookaside Buffer)", back: "Caches recent virtual-to-physical page translations", topic: "Virtual Memory" },
    ],
  },
  {
    id: "cat-bio-resp",
    subject: "Biology",
    type: "Note Pack",
    title: "Cellular Respiration & ATP Yield Breakdown",
    difficulty: "Intermediate",
    estimatedMin: 10,
    summary: "Step-by-step inputs, outputs, and regulatory enzymes across glycolysis, pyruvate oxidation, Krebs, and ETC.",
    cards: [
      { front: "Rate-limiting enzyme of glycolysis", back: "Phosphofructokinase-1 (PFK-1)", topic: "Metabolism" },
      { front: "Final electron acceptor in aerobic ETC", back: "Molecular oxygen (O2), forming H2O", topic: "Metabolism" },
    ],
  },
  {
    id: "cat-bio-gen",
    subject: "Biology",
    type: "Question Bank",
    title: "Molecular Genetics & DNA Replication Drills",
    difficulty: "Intermediate",
    estimatedMin: 14,
    summary: "High-yield MCAT/university questions on leading vs lagging strands, Okazaki fragments, and lac operon.",
    cards: [
      { front: "Direction DNA polymerase synthesizes new strands", back: "5' to 3' direction only", topic: "Genetics" },
      { front: "Enzyme joining Okazaki fragments", back: "DNA Ligase", topic: "Genetics" },
    ],
  },
  {
    id: "cat-chem-sn",
    subject: "Organic Chemistry",
    type: "Note Pack",
    title: "SN1, SN2, E1, E2 Decision Matrix",
    difficulty: "Advanced",
    estimatedMin: 16,
    summary: "Substrate, nucleophile/base strength, solvent effects, and stereochemical outcomes for substitution vs elimination.",
    cards: [
      { front: "Solvent that accelerates SN2 reactions", back: "Polar aprotic solvents (DMSO, acetone, DMF)", topic: "Mechanisms" },
      { front: "Rate law of SN1 mechanism", back: "Rate = k[Substrate] (unimolecular)", topic: "Mechanisms" },
    ],
  },
  {
    id: "cat-chem-spec",
    subject: "Organic Chemistry",
    type: "Question Bank",
    title: "IR & 1H NMR Spectroscopy Peak Bank",
    difficulty: "Intermediate",
    estimatedMin: 12,
    summary: "Diagnostic IR wavenumbers (C=O, O-H, N-H) and NMR chemical shift ranges with splitting patterns.",
    cards: [
      { front: "Strong sharp IR peak around 1715 cm^-1", back: "Carbonyl stretch (C=O)", topic: "Spectroscopy" },
      { front: "Broad IR band at 3200–3600 cm^-1", back: "Alcohol O-H stretch", topic: "Spectroscopy" },
    ],
  },
  {
    id: "cat-calc-int",
    subject: "Calculus",
    type: "Note Pack",
    title: "Integration Techniques & Series Convergence",
    difficulty: "Intermediate",
    estimatedMin: 18,
    summary: "u-substitution, integration by parts (LIATE), partial fractions, ratio test, and alternating series error bounds.",
    cards: [
      { front: "Integration by parts formula", back: "∫u dv = uv - ∫v du", topic: "Integration" },
      { front: "p-series Σ(1/n^p) converges when", back: "p > 1", topic: "Series" },
    ],
  },
  {
    id: "cat-econ-macro",
    subject: "Economics",
    type: "Note Pack",
    title: "Macroeconomics: AD-AS, Monetary & Fiscal Policy",
    difficulty: "Foundational",
    estimatedMin: 10,
    summary: "Open-market operations, money multiplier, Phillips curve trade-offs, and crowding-out mechanics.",
    cards: [
      { front: "Money multiplier formula (simple)", back: "1 / Reserve Requirement Ratio", topic: "Monetary Policy" },
      { front: "Open-market purchase of bonds effect", back: "Increases money supply and lowers nominal interest rates", topic: "Monetary Policy" },
    ],
  },
  {
    id: "cat-psych-mem",
    subject: "Psychology",
    type: "Question Bank",
    title: "Cognitive Psychology: Memory & Conditioning",
    difficulty: "Foundational",
    estimatedMin: 11,
    summary: "Working memory model, classical vs operant reinforcement schedules, and retrieval-induced forgetting.",
    cards: [
      { front: "Most resistant reinforcement schedule to extinction", back: "Variable-ratio schedule", topic: "Learning" },
      { front: "Brain structure critical for consolidating new explicit memories", back: "Hippocampus", topic: "Memory" },
    ],
  },
];

export function filterCatalogItems(items = CATALOG_ITEMS, { subject = "All", type = "All", query = "" } = {}) {
  const q = String(query || "").trim().toLowerCase();
  return (items || []).filter((item) => {
    if (subject !== "All" && item.subject !== subject) return false;
    if (type !== "All" && item.type !== type) return false;
    if (q && !`${item.title} ${item.subject} ${item.summary}`.toLowerCase().includes(q)) return false;
    return true;
  });
}
