import { apiFetch } from "./api.js";
import { scheduleFsrsCard } from "./workspaceEngine.js";

const STORAGE_KEY = "studeq_workspace_v1";

/**
 * Rich initial dataset mirroring the 50 Stitch private workspace screens
 * so every screen works interactively immediately and syncs seamlessly when
 * live server endpoints respond.
 */
export function createInitialWorkspaceStore() {
  return {
    onboardingComplete: true,
    preferences: {
      goal: "Ace Midterms & Finals",
      courses: [
        "Organic Chemistry II",
        "Cell Biology & Genetics",
        "Macroeconomics",
        "Advanced Calculus",
      ],
      dailyMinutesGoal: 45,
      preferredFormat: "cornell",
      notifications: { dueReminders: true, examCountdowns: true, weeklyDigest: false },
    },
    streakDays: 7,
    xp: 1420,
    level: 8,
    quota: {
      planId: "free",
      quizzesUsed: 3,
      quizzesLimit: 5,
      ragDocsUsed: 2,
      ragDocsLimit: 3,
    },
    notes: [
      {
        id: "note-chem-sn2",
        title: "Organic Chemistry Reaction Mechanisms",
        course: "Organic Chemistry II",
        updatedAt: "2h ago",
        retentionScore: 94,
        summary: "Detailed breakdown of SN1, SN2 pathways, stereochemistry inversion, and polar aprotic solvents.",
        cues: [
          "What governs SN2 rate law?",
          "Why does stereochemistry invert?",
          "Which solvents favor SN2 vs SN1?",
        ],
        sections: [
          {
            heading: "Bimolecular Nucleophilic Substitution (SN2)",
            body: "Rate = k[Substrate][Nucleophile]. Backside attack proceeds through a pentacoordinate transition state with 100% Walden inversion.",
            highlight: "100% Walden inversion",
          },
          {
            heading: "Solvent Selection Matrix",
            body: "Polar aprotic solvents (DMSO, acetone, DMF) leave strong nucleophiles unsolvated and fast. Polar protic solvents stabilize carbocations in SN1.",
            highlight: "DMSO, acetone, DMF",
          },
        ],
        keyTakeaway: "SN2 is a single concerted step favored by primary substrates, strong nucleophiles, and polar aprotic solvents.",
        mindMap: {
          center: "Nucleophilic Substitution",
          nodes: [
            { id: "mm-1", label: "SN2 Kinetics", branch: "Rate & Mechanism", detail: "Second-order concerted backside attack; methyl > primary > secondary." },
            { id: "mm-2", label: "Walden Inversion", branch: "Stereochemistry", detail: "Configuration flips cleanly from (R) to (S) when nucleophile prioritizes identically." },
            { id: "mm-3", label: "Polar Aprotic Solvents", branch: "Environment", detail: "Acetone, DMSO, and acetonitrile boost nucleophilicity by avoiding H-bonding cages." },
            { id: "mm-4", label: "SN1 Carbocation", branch: "Competing Pathway", detail: "Unimolecular ionization forms planar sp2 intermediate yielding racemic mixtures." },
          ],
        },
      },
      {
        id: "note-bio-mitosis",
        title: "Cell Cycle Checkpoints & Mitosis",
        course: "Cell Biology & Genetics",
        updatedAt: "Yesterday",
        retentionScore: 89,
        summary: "G1/S restriction point, Cyclin-CDK phosphorylation cascades, and spindle assembly checkpoint.",
        cues: ["Role of MPF?", "How is anaphase triggered?"],
        sections: [
          {
            heading: "Cyclin-Dependent Kinases",
            body: "Mitotic CDK remains constant in concentration while Cyclin B accumulates through G2 to trigger nuclear envelope breakdown.",
            highlight: "Cyclin B accumulates through G2",
          },
        ],
        keyTakeaway: "APC/C ubiquitinates securin to free separase, cleaving cohesin rings at the metaphase-anaphase transition.",
        mindMap: {
          center: "Cell Cycle Control",
          nodes: [
            { id: "bm-1", label: "G1 Restriction", branch: "DNA Integrity", detail: "p53 induces p21 to halt CDK2 when double-strand breaks occur." },
            { id: "bm-2", label: "Spindle Checkpoint", branch: "Kinetochore", detail: "Unattached kinetochores inhibit Cdc20-APC/C until amphitelic attachment." },
          ],
        },
      },
      {
        id: "note-macro-policy",
        title: "Fiscal Multipliers & IS-LM Equilibrium",
        course: "Macroeconomics",
        updatedAt: "5d ago",
        retentionScore: 91,
        summary: "Keynesian spending multipliers, crowding-out mechanics, and liquidity trap boundary cases.",
        cues: ["Spending multiplier formula?", "When is crowding out zero?"],
        sections: [
          {
            heading: "IS Curve Shifts & Crowding Out",
            body: "Expansionary fiscal stimulus shifts IS right. When the central bank targets interest rates or hits the zero lower bound, investment crowding out vanishes.",
            highlight: "zero lower bound",
          },
        ],
        keyTakeaway: "Fiscal multiplier = 1 / (1 - MPC); maximizes during liquidity traps.",
        mindMap: {
          center: "Fiscal Policy",
          nodes: [
            { id: "mac-1", label: "Spending Multiplier", branch: "Keynesian", detail: "1 / (1 - MPC) amplifies autonomous government purchases." },
            { id: "mac-2", label: "Crowding Out", branch: "Money Market", detail: "Higher output lifts money demand and equilibrium real interest rates." },
          ],
        },
      },
    ],
    decks: [
      {
        id: "deck-chem-fsrs",
        title: "Organic Chemistry — Mechanisms & Reagents",
        course: "Organic Chemistry II",
        dueCount: 6,
        retention: 93,
        cards: [
          {
            id: "fc-1",
            front: "What stereochemical outcome defines an SN2 reaction at a single chiral center?",
            back: "100% Walden inversion (backside attack flips R/S configuration).",
            clozeTemplate: "SN2 proceeds with [[100% Walden inversion]] via [[backside attack]].",
            topic: "SN2 Kinetics",
            intervalDays: 2,
            easeFactor: 2.5,
            reps: 1,
            lapses: 0,
            dueNow: true,
          },
          {
            id: "fc-2",
            front: "Which class of solvents maximizes SN2 nucleophilicity by avoiding H-bonding cages?",
            back: "Polar aprotic solvents (e.g., DMSO, acetone, DMF, HMPA).",
            clozeTemplate: "Polar [[aprotic]] solvents like [[DMSO]] accelerate SN2.",
            topic: "Solvent Effects",
            intervalDays: 1,
            easeFactor: 2.4,
            reps: 1,
            lapses: 0,
            dueNow: true,
          },
          {
            id: "fc-3",
            front: "Why do tertiary substrates fail to undergo SN2 substitution?",
            back: "Severe steric hindrance blocks the nucleophile's 180-degree backside trajectory.",
            topic: "Steric Hindrance",
            intervalDays: 3,
            easeFactor: 2.6,
            reps: 2,
            lapses: 0,
            dueNow: true,
          },
        ],
      },
      {
        id: "deck-bio-fsrs",
        title: "Cell Biology — Mitosis & Signaling",
        course: "Cell Biology & Genetics",
        dueCount: 6,
        retention: 89,
        cards: [
          {
            id: "fc-bio-1",
            front: "Which enzyme complex degrades securin to initiate sister chromatid separation?",
            back: "APC/C-Cdc20 ubiquitinates securin, unleashing separase to cleave cohesin.",
            topic: "Anaphase",
            intervalDays: 1,
            easeFactor: 2.5,
            reps: 1,
            lapses: 0,
            dueNow: true,
          },
          {
            id: "fc-bio-2",
            front: "What protein halts G1/S progression when DNA damage stabilizes p53?",
            back: "p21 (CDK inhibitor that binds and suppresses Cyclin E-CDK2).",
            topic: "Checkpoints",
            intervalDays: 2,
            easeFactor: 2.5,
            reps: 1,
            lapses: 0,
            dueNow: true,
          },
        ],
      },
    ],
    occlusionDecks: [
      {
        id: "occ-1",
        title: "SN2 Transition State Orbital Diagram",
        course: "Organic Chemistry II",
        masks: [
          { id: "m-1", label: "Nucleophile (HOMO)", x: 12, y: 38, w: 22, h: 18, revealed: false },
          { id: "m-2", label: "Trigonal Bipyramidal sp2 C", x: 42, y: 24, w: 22, h: 24, revealed: false },
          { id: "m-3", label: "Leaving Group (X-)", x: 70, y: 40, w: 20, h: 18, revealed: false },
        ],
      },
    ],
    quizzes: [
      {
        id: "quiz-chem-1",
        title: "SN1 / SN2 & Stereochemistry Checkpoint",
        course: "Organic Chemistry II",
        durationMinutes: 15,
        lastScore: 85,
        questions: [
          {
            id: "q-1",
            topic: "SN2 Kinetics",
            bloomLevel: "Apply",
            prompt: "Doubling [CH3Br] and tripling [NaCN] in DMSO changes the SN2 initial rate by:",
            options: ["2x", "3x", "6x", "No change (unimolecular)"],
            correctOption: 2,
            explanation: "SN2 obeys Rate = k[Substrate][Nucleophile], so 2 x 3 = 6x.",
            citation: "Organic_Chem_Ch7.pdf [p. 14]",
          },
          {
            id: "q-2",
            topic: "Solvent Effects",
            bloomLevel: "Analyze",
            prompt: "Which solvent pair most strongly accelerates chloride ion attack on 1-bromobutane?",
            options: ["Water / Ethanol", "DMSO / Acetone", "Acetic Acid / Methanol", "Hexane / Benzene"],
            correctOption: 1,
            explanation: "Polar aprotic solvents dissolve cations without hydrogen-bonding the anion nucleophile.",
            citation: "Organic_Chem_Ch7.pdf [p. 19]",
          },
          {
            id: "q-3",
            topic: "SN1 Stereochemistry",
            bloomLevel: "Understand",
            prompt: "Solvolysis of pure (R)-3-bromo-3-methylhexane in methanol yields predominantly:",
            options: ["100% (R) product", "100% (S) product", "Racemic (R)+(S) mixture", "E2 alkene only"],
            correctOption: 2,
            explanation: "Planar sp2 carbocation intermediates are attacked from both faces, producing racemization.",
            citation: "Organic_Chem_Ch7.pdf [p. 24]",
          },
        ],
      },
    ],
    ragDocs: [
      {
        id: "rag-chem-ch7",
        title: "Organic_Chem_Ch7_Nucleophilic_Substitution.pdf",
        course: "Organic Chemistry II",
        pages: 42,
        vectors: 1420,
        updatedAt: "Today",
        pageExcerpts: {
          14: "Page 14 — Rate Laws of Bimolecular Substitution: Because both substrate and nucleophile appear in the transition state, doubling either reactant proportionally scales collision frequency.",
          19: "Page 19 — Polar Aprotic Solvation: Dimethyl sulfoxide (DMSO) coordinates hard Li+/Na+ counterions via its oxygen dipole while leaving Br- and CN- naked.",
          24: "Page 24 — Stereochemical Consequences: Front-side steric shielding from the departing halide occasionally tilts SN1 toward slight inversion bias (~55:45).",
        },
        messages: [
          {
            id: "msg-1",
            role: "assistant",
            text: "Indexed 42 pages (1,420 vectors). Ask any question and click citation chips like [p. 14] or [p. 19] to inspect the exact source passage.",
            citations: [14, 19],
          },
        ],
      },
      {
        id: "rag-macro-fiscal",
        title: "Macroeconomics_Fiscal_Multipliers_Review.pdf",
        course: "Macroeconomics",
        pages: 28,
        vectors: 890,
        updatedAt: "3d ago",
        pageExcerpts: {
          6: "Page 6 — Keynesian Cross Equilibrium: Changes in autonomous G multiply through household marginal propensity to consume (MPC).",
          11: "Page 11 — Zero Lower Bound Evidence: Empirical defense spending multipliers reach 1.5x when monetary policy accommodates.",
        },
        messages: [
          {
            id: "msg-m1",
            role: "assistant",
            text: "Loaded 28 pages covering Keynesian multipliers and IS-LM crowding out [p. 6] [p. 11].",
            citations: [6, 11],
          },
        ],
      },
    ],
    podcasts: [
      {
        id: "pod-chem-sn2",
        title: "SN2 vs SN1 Mechanism Deep Dive (Dual Host)",
        course: "Organic Chemistry II",
        durationSec: 492,
        hosts: ["Dr. Maya (Synthesis)", "Leo (Exam Strategist)"],
        transcript: [
          { timeSec: 12, speaker: "Maya", line: "Notice why acetone unlocks azide nucleophiles: zero acidic hydrogens to cage the anion.", citationPage: 19 },
          { timeSec: 48, speaker: "Leo", line: "And on organic exams, always check methyl and primary halides first before guessing E2!", citationPage: 14 },
          { timeSec: 94, speaker: "Maya", line: "Right — bulky tert-butoxide pushes secondary substrates cleanly toward E2 elimination.", citationPage: 24 },
        ],
      },
    ],
    timetableEvents: [
      {
        id: "tt-1",
        title: "SN2 Mechanism Drill",
        course: "Organic Chemistry II",
        day: "Mon",
        time: "09:00",
        durationMin: 50,
        startIso: "2026-12-07T09:00:00Z",
        endIso: "2026-12-07T09:50:00Z",
        location: "StudeQ Focus Studio",
      },
      {
        id: "tt-2",
        title: "FSRS Spaced Recall Block",
        course: "Cell Biology & Genetics",
        day: "Wed",
        time: "14:00",
        durationMin: 30,
        startIso: "2026-12-09T14:00:00Z",
        endIso: "2026-12-09T14:30:00Z",
        location: "Mobile Commute Mode",
      },
      {
        id: "tt-3",
        title: "IS-LM Timed Mock Quiz",
        course: "Macroeconomics",
        day: "Fri",
        time: "17:00",
        durationMin: 45,
        startIso: "2026-12-11T17:00:00Z",
        endIso: "2026-12-11T17:45:00Z",
        location: "StudeQ Timed Runner",
      },
    ],
    examPlan: {
      examName: "Organic Chemistry Final",
      course: "Organic Chemistry II",
      daysRemaining: 14,
      targetScore: 92,
      tasks: [
        { id: "task-1", title: "Finish Ch.7 SN1/SN2 problem set", due: "Dec 5", weight: 2, done: true },
        { id: "task-2", title: "Review 24 FSRS stereochemistry cards", due: "Dec 6", weight: 2, done: true },
        { id: "task-3", title: "Annotate E1 vs E2 competing base chart", due: "Dec 8", weight: 3, done: false },
        { id: "task-4", title: "Run 30-question timed spectroscopy mock", due: "Dec 12", weight: 3, done: false },
      ],
    },
    studyRooms: [
      {
        id: "room-orgo-204",
        name: "Orgo II Final Sprint",
        course: "Organic Chemistry II",
        inviteCode: "ORGO-204-VS",
        peers: [
          { id: "p-1", name: "Kanchan", initials: "KN", streak: 7, status: "Focused" },
          { id: "p-2", name: "Aarav", initials: "AR", streak: 11, status: "Reviewing Cards" },
          { id: "p-3", name: "Maya", initials: "MY", streak: 5, status: "In RAG Chat" },
        ],
        messages: [
          { id: "rm-1", sender: "Aarav", text: "Just shared 18 FSRS reagent cards in the room deck!", time: "2m ago" },
          { id: "rm-2", sender: "Maya", text: "Joining the 25m focus block now.", time: "1m ago" },
        ],
      },
    ],
    doiCatalog: [
      {
        doi: "10.1021/ja01577a012",
        title: "Solvent Effects on Bimolecular Nucleophilic Substitution Rates in Dipolar Aprotic Media",
        journal: "J. Am. Chem. Soc.",
        year: 2024,
        citationsCount: 412,
        pinned: true,
      },
      {
        doi: "10.1038/nrm3921",
        title: "Spindle Assembly Checkpoint Mechanics and APC/C-Cdc20 Timing",
        journal: "Nat. Rev. Mol. Cell Biol.",
        year: 2025,
        citationsCount: 289,
        pinned: false,
      },
    ],
  };
}

export function loadWorkspaceStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialWorkspaceStore();
    const parsed = JSON.parse(raw);
    return { ...createInitialWorkspaceStore(), ...parsed };
  } catch {
    return createInitialWorkspaceStore();
  }
}

export function saveWorkspaceStore(store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors in constrained environments
  }
}

/**
 * Attempts a backend API call and falls back seamlessly to local persistence
 * so client workflows work identically before and after server endpoints land.
 */
export async function syncWithServerOrLocal(path, options, fallbackFn) {
  try {
    const res = await apiFetch(path, options);
    if (res.status === 402) {
      return { quotaExceeded: true, status: 402 };
    }
    if (res.ok) {
      const json = await res.json().catch(() => null);
      if (json && json.data !== undefined) {
        return { fromServer: true, data: json.data };
      }
    }
  } catch {
    // Server offline or route not implemented yet — fall back to local adapter
  }
  return { fromServer: false, data: fallbackFn() };
}

/**
 * Computes updated deck card after FSRS grading and updates total due counters.
 */
export function applyCardGradeToStore(store, deckId, cardId, rating) {
  const nextDecks = store.decks.map((deck) => {
    if (deck.id !== deckId) return deck;
    const nextCards = deck.cards.map((c) => {
      if (c.id !== cardId) return c;
      const scheduled = scheduleFsrsCard(c, rating);
      return { ...scheduled, dueNow: rating === "again" };
    });
    const dueCount = nextCards.filter((c) => c.dueNow !== false).length;
    return { ...deck, cards: nextCards, dueCount };
  });
  return {
    ...store,
    xp: store.xp + (rating === "again" ? 5 : 15),
    decks: nextDecks,
  };
}
