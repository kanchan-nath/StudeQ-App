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
    cues: [
      "What is the amortized lookup complexity of a Hash Table?",
      "Why does Merge Sort guarantee O(n log n) worst-case time?",
      "Which traversal finds shortest paths in unweighted graphs?",
    ],
    sections: [
      {
        heading: "Hash Tables & Dynamic Arrays",
        body: "Hash tables deliver O(1) amortized lookup and insertion when load factor is bounded via resizing. Dynamic arrays offer O(1) random indexing and O(1) amortized push.",
        highlight: "O(1) amortized lookup",
      },
      {
        heading: "Sorting & Graph Traversals",
        body: "Merge Sort guarantees O(n log n) worst-case runtime with O(n) auxiliary memory. Breadth-First Search (BFS) computes shortest paths in unweighted graphs in O(V + E).",
        highlight: "BFS in O(V + E)",
      },
    ],
    keyTakeaway: "Choose data structures by worst-case vs amortized bounds: Hash Tables for O(1) lookup, Heaps for O(log n) priority ops, and BFS for shortest unweighted paths.",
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
    cues: [
      "Which enzyme acts as the committed rate-limiting step of glycolysis?",
      "What serves as the final electron acceptor in aerobic respiration?",
    ],
    sections: [
      {
        heading: "Glycolysis & PFK-1 Regulation",
        body: "Phosphofructokinase-1 (PFK-1) catalyzes the committed step converting fructose-6-phosphate to fructose-1,6-bisphosphate; inhibited by high ATP/citrate and activated by AMP.",
        highlight: "Phosphofructokinase-1 (PFK-1)",
      },
      {
        heading: "Electron Transport Chain & Oxidative Phosphorylation",
        body: "NADH and FADH2 donate electrons through Complexes I–IV to pump protons across the inner mitochondrial membrane, with molecular oxygen (O2) acting as the terminal electron acceptor forming H2O.",
        highlight: "Molecular oxygen (O2)",
      },
    ],
    keyTakeaway: "PFK-1 governs glycolytic flux while O2 pulls electrons through the mitochondrial ETC to power ATP synthase.",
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
    cues: [
      "Which solvent class maximizes SN2 reaction rates?",
      "Why does SN1 depend solely on substrate concentration?",
    ],
    sections: [
      {
        heading: "SN2 Concerted Backside Substitution",
        body: "Methyl and primary substrates with strong, unhindered nucleophiles in polar aprotic solvents (DMSO, acetone, DMF) undergo bimolecular backside attack with 100% Walden inversion.",
        highlight: "Polar aprotic solvents (DMSO, acetone, DMF)",
      },
      {
        heading: "SN1 Unimolecular Carbocation Pathway",
        body: "Tertiary substrates in polar protic solvents ionize slowly to a planar sp2 carbocation (Rate = k[Substrate]), yielding racemic mixtures and competing E1 elimination.",
        highlight: "Rate = k[Substrate]",
      },
    ],
    keyTakeaway: "Match substrate sterics, nucleophile vs base strength, and protic vs aprotic solvent to separate SN2/E2 from SN1/E1.",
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
    cues: [
      "What is the integration by parts formula and LIATE priority?",
      "For which values of p does the p-series Σ(1/n^p) converge?",
    ],
    sections: [
      {
        heading: "Integration by Parts (LIATE)",
        body: "Apply ∫u dv = uv - ∫v du, choosing u by LIATE (Logarithmic, Inverse trig, Algebraic, Trigonometric, Exponential) so repeated differentiation simplifies the remaining integral.",
        highlight: "∫u dv = uv - ∫v du",
      },
      {
        heading: "Series Convergence Benchmarks",
        body: "The p-series Σ(1/n^p) converges strictly when p > 1 and diverges for p <= 1 (including the harmonic series p = 1). Use Ratio Test when factorials or n-th powers appear.",
        highlight: "p > 1",
      },
    ],
    keyTakeaway: "Choose u via LIATE for integration by parts and test infinite series against p-series (p > 1) and Ratio Test boundaries.",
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
    cues: [
      "How is the simple money multiplier calculated from reserve requirements?",
      "How do open-market bond purchases affect money supply and interest rates?",
    ],
    sections: [
      {
        heading: "Monetary Policy & Open-Market Operations",
        body: "When the central bank buys government bonds on the open market, bank reserves expand, increasing the money supply via the simple money multiplier (1 / Reserve Requirement Ratio) and lowering nominal interest rates.",
        highlight: "1 / Reserve Requirement Ratio",
      },
      {
        heading: "Fiscal Stimulus & Crowding Out",
        body: "Expansionary fiscal policy shifts Aggregate Demand right, though higher equilibrium interest rates can partially crowd out private investment unless monetary policy accommodates.",
        highlight: "Increases money supply and lowers nominal interest rates",
      },
    ],
    keyTakeaway: "Open-market bond purchases expand reserves by 1/RRR to lower rates, while fiscal stimulus boosts AD subject to crowding-out effects.",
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

/**
 * Converts a curated catalog pack into a validated manual Cornell Note payload
 * ready for WorkspaceProvider.createManualNote / POST /api/notes.
 */
export function buildNotePayloadFromCatalogPack(pack = {}) {
  const title = String(pack.title || "Curated Study Note").trim();
  const course = String(pack.subject || pack.course || "General").trim() || "General";
  const summary = String(pack.summary || "").trim();
  const cards = Array.isArray(pack.cards) ? pack.cards : [];

  const cues =
    Array.isArray(pack.cues) && pack.cues.length > 0
      ? pack.cues.map((c) => String(c || "").trim()).filter(Boolean)
      : cards.map((c) => String(c?.front || "").trim()).filter(Boolean);

  let sections = Array.isArray(pack.sections)
    ? pack.sections
        .map((s) => ({
          heading: String(s?.heading || "").trim(),
          body: String(s?.body || "").trim(),
          highlight: String(s?.highlight || "").trim(),
        }))
        .filter((s) => s.heading && s.body)
    : [];

  if (sections.length === 0) {
    sections = cards
      .map((c, idx) => ({
        heading: String(c?.topic || `Key Concept ${idx + 1}`).trim(),
        body: [c?.front, c?.back].filter(Boolean).join(" — ").trim(),
        highlight: String(c?.back || "").trim().slice(0, 80),
      }))
      .filter((s) => s.heading && s.body);
  }

  if (sections.length === 0 && summary) {
    sections = [{ heading: "Overview", body: summary, highlight: "" }];
  }

  const keyTakeaway =
    String(pack.keyTakeaway || "").trim() ||
    summary ||
    `${title} synthesized into structured Cornell study notes.`;

  const content = sections.map((s) => `## ${s.heading}\n${s.body}`).join("\n\n");

  return {
    title,
    course,
    summary,
    content,
    cues,
    sections,
    keyTakeaway,
  };
}
