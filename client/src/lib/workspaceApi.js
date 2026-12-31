import { apiFetch } from "./api.js";
import { scheduleFsrsCard } from "./workspaceEngine.js";

const TRIAL_STORAGE_KEY = "studeq_workspace_trial_v1";

/**
 * Clean, zero-hardcoded workspace state for all real (non-trial) users.
 * Every collection starts empty and is hydrated strictly from the live backend/DB.
 */
export function createEmptyWorkspaceStore(user = null) {
  const xp = Number(user?.totalXp || 0);
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1;
  const planId = user?.planId || "free";
  const isPaid = planId === "pro" || planId === "premium";

  return {
    isTrialMode: false,
    hydrating: false,
    hydrationError: null,
    hydrationStatus: null,
    onboardingComplete: Boolean(user?.onboardingGoal),
    preferences: {
      goal: user?.onboardingGoal || "",
      courses: [],
      dailyMinutesGoal: Number(user?.dailyMinutes || 45),
      preferredFormat: user?.preferredFormat || "cornell",
      notifications: { dueReminders: true, examCountdowns: true, weeklyDigest: false },
    },
    streakDays: Number(user?.streak || 0),
    xp,
    level,
    quota: {
      planId,
      quizzesUsed: 0,
      quizzesLimit: isPaid ? (planId === "premium" ? 1800 : 600) : 15,
      ragDocsUsed: 0,
      ragDocsLimit: isPaid ? 50 : 3,
      dailyRemaining: user?.credits?.dailyRemaining ?? (isPaid ? (planId === "premium" ? 1800 : 600) : 15),
      dailyLimit: user?.credits?.dailyLimit ?? (isPaid ? (planId === "premium" ? 1800 : 600) : 15),
      dailyUsed: user?.credits?.dailyUsed ?? 0,
      bonusCredits: Number(user?.credits?.bonusCredits ?? user?.bonusCredits ?? 0),
      totalCredits: Number(user?.credits?.totalCredits ?? ((user?.credits?.dailyRemaining ?? 15) + Number(user?.bonusCredits || 0))),
      dailyResetsAt: user?.credits?.dailyResetsAt || null,
      buckets: user?.credits?.buckets || { welcome: 0, referral: 0, planRollover: 0, planMonthly: 0, topup: 0 },
      referralCode: user?.referralCode || "",
    },
    analytics: {
      meanRetention: 0,
      meanQuizScore: 0,
      cardsStabilized: 0,
    },
    folders: [],
    notes: [],
    decks: [],
    occlusionDecks: [],
    quizzes: [],
    ragDocs: [],
    podcasts: [],
    timetableEvents: [],
    examPlan: {
      examName: "",
      course: "",
      daysRemaining: 0,
      targetScore: 90,
      tasks: [],
      generatedDays: [],
    },
    studyRooms: [],
    doiCatalog: [],
  };
}

/**
 * Rich presentation/trial dataset shown ONLY for the dedicated trial user
 * (trialtask@studeq.app, user.isTrial === true). Never shown to real users.
 */
export function createInitialWorkspaceStore() {
  return {
    isTrialMode: true,
    hydrating: false,
    hydrationError: null,
    hydrationStatus: null,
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
      quizzesLimit: 15,
      ragDocsUsed: 2,
      ragDocsLimit: 3,
      dailyRemaining: 12,
      dailyLimit: 15,
      dailyUsed: 3,
      bonusCredits: 50,
      totalCredits: 62,
      dailyResetsAt: null,
      buckets: { welcome: 50, referral: 0, planRollover: 0, planMonthly: 0, topup: 0 },
      referralCode: "STQ-TRIAL1",
    },
    analytics: {
      meanRetention: 92,
      meanQuizScore: 85,
      cardsStabilized: 148,
    },
    folders: [
      { id: "folder-orgo", name: "Organic Chemistry", color: "#7c3aed", parentId: null },
      { id: "folder-bio", name: "Biology & Exams", color: "#059669", parentId: null }
    ],
    notes: [
      {
        id: "note-chem-sn2",
        title: "Organic Chemistry Reaction Mechanisms",
        course: "Organic Chemistry II",
        sourceType: "PDF",
        folderId: "folder-orgo",
        updatedAt: "2h ago",
        updatedAtIso: "2026-12-30T10:00:00.000Z",
        createdAt: "2026-12-28T09:00:00.000Z",
        lastAccessedAt: "2026-12-30T10:00:00.000Z",
        retentionScore: 94,
        isPinned: true,
        summary: "Detailed breakdown of SN1, SN2 pathways, stereochemistry inversion, and polar aprotic solvents.",
        content: "Rate = k[Substrate][Nucleophile]. Backside attack proceeds with 100% Walden inversion in polar aprotic solvents.",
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
        versions: [],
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
        sourceType: "Topic",
        folderId: "folder-bio",
        updatedAt: "Yesterday",
        updatedAtIso: "2026-12-29T14:00:00.000Z",
        createdAt: "2026-12-27T11:00:00.000Z",
        lastAccessedAt: "2026-12-29T14:00:00.000Z",
        retentionScore: 89,
        isPinned: false,
        summary: "G1/S restriction point, Cyclin-CDK phosphorylation cascades, and spindle assembly checkpoint.",
        content: "Mitotic CDK stays constant while Cyclin B builds through G2 to drive nuclear envelope breakdown.",
        cues: ["Role of MPF?", "How is anaphase triggered?"],
        sections: [
          {
            heading: "Cyclin-Dependent Kinases",
            body: "Mitotic CDK remains constant in concentration while Cyclin B accumulates through G2 to trigger nuclear envelope breakdown.",
            highlight: "Cyclin B accumulates through G2",
          },
        ],
        keyTakeaway: "APC/C ubiquitinates securin to free separase, cleaving cohesin rings at the metaphase-anaphase transition.",
        versions: [],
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
        sourceType: "Paste",
        folderId: null,
        updatedAt: "5d ago",
        updatedAtIso: "2026-12-25T16:00:00.000Z",
        createdAt: "2026-12-24T12:00:00.000Z",
        lastAccessedAt: "2026-12-25T16:00:00.000Z",
        retentionScore: 91,
        isPinned: false,
        summary: "Keynesian spending multipliers, crowding-out mechanics, and liquidity trap boundary cases.",
        content: "Expansionary fiscal policy shifts IS right; crowding out vanishes when rates hit the zero lower bound.",
        cues: ["Spending multiplier formula?", "When is crowding out zero?"],
        sections: [
          {
            heading: "IS Curve Shifts & Crowding Out",
            body: "Expansionary fiscal stimulus shifts IS right. When the central bank targets interest rates or hits the zero lower bound, investment crowding out vanishes.",
            highlight: "zero lower bound",
          },
        ],
        keyTakeaway: "Fiscal multiplier = 1 / (1 - MPC); maximizes during liquidity traps.",
        versions: [],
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
        dueCount: 3,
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
        dueCount: 2,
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
      generatedDays: [],
    },
    studyRooms: [
      {
        id: "room-orgo-204",
        name: "Orgo II Final Sprint",
        course: "Organic Chemistry II",
        inviteCode: "ORGO-204-VS",
        peers: [
          { id: "p-1", name: "Trial Task", initials: "TT", streak: 7, status: "Focused" },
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

// --- Server-to-UI Normalizers ---

const formatRelativeDate = (iso) => {
  if (!iso) return "Just now";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const diffMin = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
  if (diffMin < 2) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.round(diffHr / 24)}d ago`;
};

const isParsableDate = (val) => {
  if (!val) return false;
  const d = new Date(val);
  return !Number.isNaN(d.getTime());
};

export function normalizeFolder(f) {
  if (!f) return null;
  const raw = !f._id && !f.id && f.folder ? f.folder : f;
  const rawId = raw?._id || raw?.id;
  if (!rawId) return null;
  return {
    id: String(rawId),
    name: raw.name || "Untitled Folder",
    color: raw.color || "#7c3aed",
    parentId: raw.parentId ? String(raw.parentId) : null,
    ...(typeof raw.noteCount === "number" ? { noteCount: raw.noteCount } : {}),
    createdAt: raw.createdAt || null,
    updatedAt: raw.updatedAt || null,
  };
}

export function normalizeNote(n) {
  if (!n) return null;
  const raw = !n._id && !n.id && n.note ? n.note : n;
  const rawId = raw?._id || raw?.id || raw?.noteId;
  if (!rawId) return null;

  const updatedAtIso = isParsableDate(raw.updatedAtIso)
    ? raw.updatedAtIso
    : isParsableDate(raw.updatedAt)
    ? raw.updatedAt
    : isParsableDate(raw.createdAt)
    ? raw.createdAt
    : null;

  const updatedAtDisplay =
    raw.updatedAt && !isParsableDate(raw.updatedAt)
      ? String(raw.updatedAt)
      : formatRelativeDate(updatedAtIso || raw.createdAt);

  const rawMap = raw.mindMap && typeof raw.mindMap === "object" ? raw.mindMap : {};
  const mindMap = {
    center: rawMap.center || raw.title || "Concept Map",
    nodes: Array.isArray(rawMap.nodes)
      ? rawMap.nodes.map((nd, idx) => ({
          id: String(nd?.id || nd?._id || `mm-${idx}`),
          label: nd?.label || "Concept",
          branch: nd?.branch || "General",
          detail: nd?.detail || "",
        }))
      : [],
  };

  return {
    id: String(rawId),
    title: raw.title || "Untitled Note",
    course: raw.course || "General",
    sourceType: raw.sourceType || "Manual",
    folderId: raw.folderId ? String(raw.folderId) : null,
    shareToken: raw.shareToken || null,
    isDailyNote: Boolean(raw.isDailyNote),
    dailyDate: raw.dailyDate || null,
    lastAccessedAt: raw.lastAccessedAt || updatedAtIso || raw.createdAt || null,
    updatedAtIso,
    createdAt: raw.createdAt || null,
    updatedAt: updatedAtDisplay,
    retentionScore: Number(raw.retentionScore ?? 90),
    isPinned: Boolean(raw.isPinned),
    summary: raw.summary || "",
    content: typeof raw.content === "string" ? raw.content : "",
    cues: Array.isArray(raw.cues) ? raw.cues : [],
    sections: Array.isArray(raw.sections) ? raw.sections : [],
    keyTakeaway: raw.keyTakeaway || "",
    mindMap,
    versions: (Array.isArray(raw.versions) ? raw.versions : []).map((v, idx) => ({
      versionId: v?.versionId ? String(v.versionId) : String(v?.id || `v-${idx}`),
      title: v?.title || "",
      summary: v?.summary || "",
      content: typeof v?.content === "string" ? v.content : "",
      sections: Array.isArray(v?.sections) ? v.sections : [],
      keyTakeaway: v?.keyTakeaway || "",
      savedAt: v?.savedAt || null,
      reason: v?.reason || "manual_edit",
    })),
  };
}

export function normalizeDeck(d) {
  if (!d) return null;
  const cards = (Array.isArray(d.cards) ? d.cards : []).map((c, idx) => ({
    id: String(c.id || c._id || `card-${idx}`),
    front: c.front || "",
    back: c.back || "",
    clozeTemplate: c.clozeTemplate || "",
    hint: c.hint || "",
    starred: Boolean(c.starred),
    citation: c.citation || "",
    cardType: c.cardType || (c.clozeTemplate ? "cloze" : "basic"),
    topic: c.topic || "General",
    intervalDays: Number(c.intervalDays || 0),
    easeFactor: Number(c.easeFactor || 2.5),
    reps: Number(c.reps || 0),
    lapses: Number(c.lapses || 0),
    dueNow: c.dueNow !== false,
  }));
  const dueCount =
    typeof d.dueCount === "number"
      ? d.dueCount
      : cards.filter((c) => c.dueNow !== false).length;
  return {
    id: String(d._id || d.id),
    title: d.title || "Untitled Deck",
    course: d.course || "General",
    sourceType: d.sourceType || "Manual",
    sourceLabel: d.sourceLabel || "",
    cardStyle: d.cardStyle || "mixed",
    dueCount,
    retention: Number(d.retention ?? 0),
    createdAt: d.createdAt || null,
    updatedAt: d.updatedAt || null,
    cards,
  };
}

export function normalizeOcclusion(o) {
  if (!o) return null;
  return {
    id: String(o._id || o.id),
    title: o.title || "Image Occlusion Diagram",
    course: o.course || "General",
    imageUrl: o.imageUrl || "",
    masks: (Array.isArray(o.masks) ? o.masks : []).map((m, idx) => ({
      id: String(m.id || m._id || `m-${idx}`),
      label: m.label || "Hidden Region",
      x: Number(m.x ?? 20),
      y: Number(m.y ?? 20),
      w: Number(m.w ?? 22),
      h: Number(m.h ?? 16),
      revealed: Boolean(m.revealed),
    })),
  };
}

export function normalizeQuiz(q) {
  if (!q) return null;
  const scheme = q.markingScheme || {};
  const positiveMarks = Math.max(0.5, Number(scheme.positiveMarks ?? 1));
  const negativeMarkingEnabled = Boolean(scheme.negativeMarkingEnabled);
  const negativeMarks = negativeMarkingEnabled ? Math.max(0, Number(scheme.negativeMarks ?? 0)) : 0;

  const normalizeAttempt = (att) => {
    if (!att) return null;
    return {
      attemptId: String(att.attemptId || att._id || `att-${Date.now()}`),
      attemptNumber: Number(att.attemptNumber || 1),
      mode: att.mode || "full",
      totalQuestions: Number(att.totalQuestions || 0),
      attemptedCount: Number(att.attemptedCount ?? att.totalQuestions ?? 0),
      unattemptedCount: Number(att.unattemptedCount || 0),
      correctCount: Number(att.correctCount || 0),
      wrongCount: Number(att.wrongCount || 0),
      rawMarks: Number(att.rawMarks ?? att.correctCount ?? 0),
      maxMarks: Number(att.maxMarks ?? att.totalQuestions ?? 0),
      negativeMarksDeducted: Number(att.negativeMarksDeducted || 0),
      percentage: Number(att.percentage || 0),
      accuracyOnAttempted: Number(att.accuracyOnAttempted ?? att.percentage ?? 0),
      passed: Boolean(att.passed),
      timeSpentSec: Number(att.timeSpentSec || 0),
      timedOut: Boolean(att.timedOut),
      topicBreakdown: Array.isArray(att.topicBreakdown) ? att.topicBreakdown : [],
      weakTopics: Array.isArray(att.weakTopics) ? att.weakTopics : [],
      missedQuestionIds: Array.isArray(att.missedQuestionIds) ? att.missedQuestionIds : [],
      unattemptedQuestionIds: Array.isArray(att.unattemptedQuestionIds)
        ? att.unattemptedQuestionIds
        : [],
      results: Array.isArray(att.results) ? att.results : [],
      aiAdvice: att.aiAdvice || null,
      submittedAt: att.submittedAt || null,
    };
  };

  const lastAttempt = normalizeAttempt(q.lastAttempt);
  const attempts = Array.isArray(q.attempts)
    ? q.attempts.map(normalizeAttempt).filter(Boolean)
    : lastAttempt
    ? [lastAttempt]
    : [];
  const attemptCount = Number(q.attemptCount ?? attempts.length ?? (q.lastScore !== null && q.lastScore !== undefined ? 1 : 0));
  const attemptStatus =
    q.attemptStatus || (attemptCount > 0 || lastAttempt ? "attempted" : "unattempted");

  return {
    id: String(q._id || q.id),
    title: q.title || "Adaptive Quiz",
    course: q.course || "General",
    sourceType: q.sourceType || "Topic",
    sourceLabel: q.sourceLabel || "",
    sourceUrl: q.sourceUrl || "",
    timerMode: q.timerMode || "total",
    durationMinutes: Number(q.durationMinutes ?? 10),
    secondsPerQuestion: Number(q.secondsPerQuestion ?? 60),
    markingScheme: {
      positiveMarks,
      negativeMarkingEnabled,
      negativeMarks,
    },
    attemptStatus,
    attemptCount,
    lastScore: typeof q.lastScore === "number" ? q.lastScore : null,
    bestScore: typeof q.bestScore === "number" ? q.bestScore : typeof q.lastScore === "number" ? q.lastScore : null,
    lastAttempt,
    attempts,
    createdAt: q.createdAt || null,
    updatedAt: q.updatedAt || null,
    questions: (Array.isArray(q.questions) ? q.questions : []).map((item, idx) => ({
      id: String(item.id || item._id || `q-${idx}`),
      topic: item.topic || "General",
      bloomLevel: item.bloomLevel || "Apply",
      prompt: item.prompt || "",
      options: Array.isArray(item.options) ? item.options : [],
      correctOption: Number(item.correctOption ?? 0),
      explanation: item.explanation || "",
      citation: item.citation || "",
    })),
  };
}

export function normalizeRagDoc(doc) {
  if (!doc) return null;
  const pageExcerpts =
    doc.pageExcerpts && typeof doc.pageExcerpts === "object" ? doc.pageExcerpts : {};
  const docId = String(doc._id || doc.id);
  const title = doc.title || "Uploaded Document";
  const pages = Number(doc.pages || Object.keys(pageExcerpts).length || 1);
  const vectors = Number(doc.vectors || 0);

  const rawSources = Array.isArray(doc.sources) ? doc.sources : [];
  const sources =
    rawSources.length > 0
      ? rawSources.map((s, idx) => ({
          sourceId: String(s.sourceId || s.id || `src-${idx + 1}`),
          title: s.title || title,
          sourceType: s.sourceType || "PDF",
          sourceLabel: s.sourceLabel || s.title || "",
          pages: Number(s.pages || 1),
          chunkCount: Number(s.chunkCount || 1),
          selected: s.selected !== false,
          summary: s.summary || "",
          addedAt: s.addedAt || doc.createdAt || null,
        }))
      : [
          {
            sourceId: "src-primary",
            title,
            sourceType: "PDF",
            sourceLabel: title,
            pages,
            chunkCount: Math.max(1, Object.keys(pageExcerpts).length),
            selected: true,
            summary: doc.summary || "",
            addedAt: doc.createdAt || null,
          },
        ];

  const studioArtifacts = (Array.isArray(doc.studioArtifacts) ? doc.studioArtifacts : []).map(
    (a, idx) => ({
      id: String(a.id || a._id || `art-${idx}`),
      type: a.type || "study_guide",
      title: a.title || "Studio Artifact",
      content: a.content || "",
      structuredData: a.structuredData || null,
      sourceIds: Array.isArray(a.sourceIds) ? a.sourceIds : [],
      savedEntityType: a.savedEntityType || "",
      savedEntityId: a.savedEntityId || "",
      createdAt: a.createdAt || null,
    })
  );

  return {
    id: docId,
    title,
    course: doc.course || "General",
    summary: doc.summary || "",
    starterQuestions: Array.isArray(doc.starterQuestions) ? doc.starterQuestions : [],
    pages,
    vectors,
    updatedAt: formatRelativeDate(doc.updatedAt || doc.createdAt),
    pageExcerpts,
    sources,
    studioArtifacts,
    messages: (Array.isArray(doc.messages) ? doc.messages : []).map((m, idx) => ({
      id: String(m.id || m._id || `msg-${idx}`),
      role: m.role || "assistant",
      text: m.text || "",
      citations: Array.isArray(m.citations) ? m.citations : [],
      citationDetails: Array.isArray(m.citationDetails) ? m.citationDetails : [],
      suggestedQuestions: Array.isArray(m.suggestedQuestions) ? m.suggestedQuestions : [],
      grounded: m.grounded !== false,
      extractiveFallback: Boolean(m.extractiveFallback),
      pinnedNoteId: m.pinnedNoteId || "",
      createdAt: m.createdAt || null,
    })),
  };
}

export function normalizePodcast(p) {
  if (!p) return null;
  return {
    id: String(p._id || p.id),
    title: p.title || "Audio Study Overview",
    course: p.course || "General",
    durationSec: Number(p.durationSec || 300),
    hosts: Array.isArray(p.hosts) && p.hosts.length ? p.hosts : ["Dr. Maya", "Leo"],
    transcript: Array.isArray(p.transcript) ? p.transcript : [],
  };
}

export function normalizeTimetableEvent(ev) {
  if (!ev) return null;
  return {
    id: String(ev._id || ev.id),
    title: ev.title || "Study Session",
    course: ev.course || "General",
    type: ev.type || "study_block",
    status: ev.status || "scheduled",
    day: ev.day || "Mon",
    time: ev.time || "09:00",
    durationMin: Number(ev.durationMin || 50),
    startDate: ev.startDate || (ev.startIso ? String(ev.startIso).slice(0, 10) : ""),
    timezone: ev.timezone || "Asia/Kolkata",
    allDay: Boolean(ev.allDay),
    notes: ev.notes || "",
    recurrence: ev.recurrence || {
      freq: "none",
      interval: 1,
      daysOfWeek: [],
      anchorDay: null,
      endDate: "",
      count: null,
    },
    excludedDates: Array.isArray(ev.excludedDates) ? ev.excludedDates : [],
    seriesId: ev.seriesId ? String(ev.seriesId) : null,
    originalDate: ev.originalDate || "",
    linkedResource: ev.linkedResource || null,
    reminders: Array.isArray(ev.reminders) ? ev.reminders : [10],
    completedAt: ev.completedAt || null,
    actualDurationMin: ev.actualDurationMin ?? null,
    source: ev.source || "manual",
    startIso: ev.startIso || new Date().toISOString(),
    endIso: ev.endIso || new Date().toISOString(),
    location: ev.location || "StudeQ Focus Studio",
  };
}

export function normalizeExamPlan(plan) {
  if (!plan) {
    return { examName: "", course: "", daysRemaining: 0, targetScore: 90, tasks: [], generatedDays: [] };
  }
  return {
    examName: plan.examName || "",
    course: plan.course || "General",
    daysRemaining: Number(plan.daysRemaining ?? 0),
    targetScore: Number(plan.targetScore ?? 90),
    readiness: typeof plan.readiness === "number" ? plan.readiness : undefined,
    tasks: Array.isArray(plan.tasks) ? plan.tasks : [],
    generatedDays: Array.isArray(plan.generatedDays) ? plan.generatedDays : [],
  };
}

export function normalizeRoom(room, currentUserName = "You") {
  if (!room) return null;
  const hostId = room.hostId ?? room.createdById ?? null;
  const rawMembers = Array.isArray(room.members) && room.members.length ? room.members : null;
  const memberIds = Array.isArray(room.memberIds) ? room.memberIds : [];

  const peers = rawMembers
    ? rawMembers.map((m, idx) => ({
        id: String(m.userId ?? m.id ?? `p-${idx}`),
        userId: m.userId ?? null,
        name: m.name || (idx === 0 ? currentUserName : `Scholar #${m.userId || idx}`),
        initials: m.initials || String(m.name || currentUserName).slice(0, 2).toUpperCase(),
        role: m.role || (hostId !== null && String(m.userId) === String(hostId) ? "host" : "member"),
        streak: Number(m.streak || 0),
        status: m.status || "Focused",
        muted: Boolean(m.muted),
        joinedAt: m.joinedAt || null,
      }))
    : Array.isArray(room.peers) && room.peers.length
    ? room.peers.map((p, idx) => ({
        id: String(p.id ?? p.userId ?? `p-${idx}`),
        userId: p.userId ?? p.id ?? null,
        name: p.name || currentUserName,
        initials: p.initials || String(p.name || currentUserName).slice(0, 2).toUpperCase(),
        role: p.role || (idx === 0 ? "host" : "member"),
        streak: Number(p.streak || 0),
        status: p.status || "Focused",
        muted: Boolean(p.muted),
        joinedAt: p.joinedAt || null,
      }))
    : memberIds.map((uid, idx) => ({
        id: String(uid),
        userId: uid,
        name: idx === 0 ? currentUserName : `Peer #${uid}`,
        initials: idx === 0 ? currentUserName.slice(0, 2).toUpperCase() : `P${idx}`,
        role: idx === 0 ? "host" : "member",
        streak: 0,
        status: "Focused",
        muted: false,
        joinedAt: null,
      }));

  return {
    id: String(room.roomKey || room.id || room._id),
    roomKey: String(room.roomKey || room.id || room._id),
    name: room.name || "Study Room",
    course: room.course || "General",
    description: room.description || "",
    inviteCode: room.inviteCode || "",
    visibility: room.visibility || "private",
    isLocked: Boolean(room.isLocked),
    maxCapacity: Number(room.maxCapacity || 25),
    hostId: hostId !== null ? String(hostId) : peers[0]?.id || null,
    peers,
    goals: Array.isArray(room.goals)
      ? room.goals.map((g, idx) => ({
          id: String(g.id || g._id || `goal-${idx}`),
          title: g.title || "",
          done: Boolean(g.done),
          createdByName: g.createdByName || "Member",
          completedByName: g.completedByName || "",
        }))
      : [],
    sharedAssets: Array.isArray(room.sharedAssets)
      ? room.sharedAssets.map((a, idx) => ({
          id: String(a.id || a._id || `asset-${idx}`),
          assetType: a.assetType || "note",
          assetId: String(a.assetId || ""),
          title: a.title || "Shared Resource",
          course: a.course || "General",
          sharedById: a.sharedById !== undefined ? String(a.sharedById) : "",
          sharedByName: a.sharedByName || "Member",
          sharedAt: a.sharedAt || null,
        }))
      : [],
    timerState: room.timerState || null,
    activeBattle: room.activeBattle || null,
    messages: (Array.isArray(room.messages) ? room.messages : []).map((m, idx) => ({
      id: String(m.id || m._id || `rm-${idx}`),
      clientMessageId: m.clientMessageId || "",
      sender: m.sender || "Member",
      senderId: m.senderId !== undefined ? String(m.senderId) : "",
      type: m.type || (m.sender === "System" ? "system" : "chat"),
      text: m.text || "",
      replyTo: m.replyTo?.id ? m.replyTo : null,
      mentions: Array.isArray(m.mentions) ? m.mentions : [],
      reactions: Array.isArray(m.reactions) ? m.reactions : [],
      pinned: Boolean(m.pinned),
      editedAt: m.editedAt || null,
      deleted: Boolean(m.deleted),
      assetRef: m.assetRef?.assetId ? m.assetRef : null,
      time: m.time || m.timeLabel || formatRelativeDate(m.createdAt),
    })),
  };
}

export function normalizeDoi(item) {
  if (!item) return null;
  return {
    doi: item.doi || "",
    title: item.title || "",
    journal: item.journal || "Academic Journal",
    year: Number(item.year || 2025),
    citationsCount: Number(item.citationsCount || 0),
    pinned: Boolean(item.pinned),
  };
}

/**
 * Fetches JSON data from an API endpoint while preserving HTTP status & error details.
 */
async function fetchJsonWithStatus(path) {
  try {
    const res = await apiFetch(path, { method: "GET" });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        message: json?.message || `Request failed (${res.status})`,
        data: null,
      };
    }
    return { ok: true, status: res.status, message: "", data: json?.data ?? null };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      message: err?.message || "Network error",
      data: null,
    };
  }
}

/**
 * Fetches JSON data from an API endpoint; returns null on non-OK or network failure.
 */
async function fetchJsonSafe(path) {
  const res = await fetchJsonWithStatus(path);
  return res.ok ? res.data : null;
}

/**
 * Hydrates the full workspace store strictly from live backend APIs for real users.
 */
export async function hydrateWorkspaceFromServer(user) {
  const base = createEmptyWorkspaceStore(user);
  const [
    dashboard,
    foldersRes,
    notesRes,
    decksRaw,
    occlusionRaw,
    quizzesRaw,
    ragRaw,
    podcastsRaw,
    timetableRaw,
    examPlanRaw,
    analyticsRaw,
    roomsRaw,
    creditsRaw,
  ] = await Promise.all([
    fetchJsonSafe("/api/dashboard"),
    fetchJsonWithStatus("/api/folders"),
    fetchJsonWithStatus("/api/notes"),
    fetchJsonSafe("/api/flashcards"),
    fetchJsonSafe("/api/flashcards/occlusion"),
    fetchJsonSafe("/api/quizzes"),
    fetchJsonSafe("/api/rag"),
    fetchJsonSafe("/api/podcasts"),
    fetchJsonSafe("/api/timetable"),
    fetchJsonSafe("/api/exam-plan"),
    fetchJsonSafe("/api/analytics"),
    fetchJsonSafe("/api/rooms"),
    fetchJsonSafe("/api/billing/credits"),
  ]);

  const foldersRaw = foldersRes.ok ? foldersRes.data : null;
  const notesRaw = notesRes.ok ? notesRes.data : null;
  const failedSync =
    !notesRes.ok && notesRes.status !== 401
      ? notesRes
      : !foldersRes.ok && foldersRes.status !== 401
      ? foldersRes
      : null;

  const foldersList = Array.isArray(foldersRaw) ? foldersRaw : foldersRaw?.folders || [];
  const notesList = Array.isArray(notesRaw) ? notesRaw : notesRaw?.notes || [];
  const decksList = Array.isArray(decksRaw) ? decksRaw : decksRaw?.decks || [];
  const profile = dashboard?.profile || {};
  const credits = creditsRaw || dashboard?.credits || {};

  const planId = credits.planId || profile.planId || base.quota.planId;
  const dailyLimit = Number(credits.dailyLimit ?? (planId === "free" ? 15 : planId === "premium" ? 1800 : 600));
  const dailyUsed = Number(credits.dailyUsed ?? 0);
  const dailyRemaining = Number(credits.dailyRemaining ?? Math.max(0, dailyLimit - dailyUsed));
  const bonusCredits = Number(credits.bonusCredits ?? 0);
  const totalCredits = Number(credits.totalCredits ?? (dailyRemaining + bonusCredits));

  return {
    ...base,
    isTrialMode: false,
    hydrating: false,
    hydrationError: failedSync ? failedSync.message : null,
    hydrationStatus: failedSync ? failedSync.status : null,
    onboardingComplete: Boolean(profile.onboardingGoal || user?.onboardingGoal),
    preferences: {
      ...base.preferences,
      goal: profile.onboardingGoal ?? base.preferences.goal,
      courses: Array.isArray(dashboard?.courses) ? dashboard.courses : [],
      dailyMinutesGoal: Number(profile.dailyMinutesGoal ?? base.preferences.dailyMinutesGoal),
      preferredFormat: profile.preferredFormat ?? base.preferences.preferredFormat,
    },
    streakDays: Number(profile.streakDays ?? analyticsRaw?.streakDays ?? base.streakDays),
    xp: Number(profile.xp ?? analyticsRaw?.xp ?? base.xp),
    level: Number(profile.level ?? base.level),
    quota: {
      planId,
      quizzesUsed: dailyUsed,
      quizzesLimit: dailyLimit,
      ragDocsUsed: Array.isArray(ragRaw) ? ragRaw.length : 0,
      ragDocsLimit: planId === "free" ? 3 : 50,
      dailyRemaining,
      dailyLimit,
      dailyUsed,
      bonusCredits,
      totalCredits,
      dailyResetsAt: credits.dailyResetsAt || null,
      buckets: credits.buckets || { welcome: 0, referral: 0, planRollover: 0, planMonthly: 0, topup: 0 },
      referralCode: credits.referralCode || user?.referralCode || "",
    },
    analytics: {
      meanRetention: Number(analyticsRaw?.meanRetention ?? 0),
      meanQuizScore: Number(analyticsRaw?.meanQuizScore ?? 0),
      cardsStabilized: Number(analyticsRaw?.cardsStabilized ?? 0),
    },
    folders: foldersList.map(normalizeFolder).filter(Boolean),
    notes: notesList.map(normalizeNote).filter(Boolean),
    decks: decksList.map(normalizeDeck).filter(Boolean),
    occlusionDecks: Array.isArray(occlusionRaw) ? occlusionRaw.map(normalizeOcclusion).filter(Boolean) : [],
    quizzes: Array.isArray(quizzesRaw) ? quizzesRaw.map(normalizeQuiz).filter(Boolean) : [],
    ragDocs: Array.isArray(ragRaw) ? ragRaw.map(normalizeRagDoc).filter(Boolean) : [],
    podcasts: Array.isArray(podcastsRaw) ? podcastsRaw.map(normalizePodcast).filter(Boolean) : [],
    timetableEvents: Array.isArray(timetableRaw) ? timetableRaw.map(normalizeTimetableEvent).filter(Boolean) : [],
    examPlan: normalizeExamPlan(examPlanRaw),
    studyRooms: Array.isArray(roomsRaw)
      ? roomsRaw.map((r) => normalizeRoom(r, user?.name || "You")).filter(Boolean)
      : [],
    doiCatalog: Array.isArray(analyticsRaw?.pinnedDois)
      ? analyticsRaw.pinnedDois.map(normalizeDoi).filter(Boolean)
      : [],
  };
}

/**
 * Merges a completed server hydration payload with any concurrent local mutations
 * made while the hydration request was in flight so newly created/edited/deleted
 * items are never overwritten by a stale hydration snapshot.
 */
export function mergeHydratedWorkspaceState(
  prev = {},
  hydrated = {},
  mutations = {},
  { preserveUnseenPrev = false } = {}
) {
  const mergeCollection = (
    hydratedList = [],
    prevList = [],
    upserts = new Map(),
    deletes = new Set()
  ) => {
    const upsertMap = upserts instanceof Map ? upserts : new Map();
    const deleteSet = deletes instanceof Set ? deletes : new Set();

    const baseFiltered = (Array.isArray(hydratedList) ? hydratedList : [])
      .filter((item) => item?.id && !deleteSet.has(item.id))
      .map((item) => (upsertMap.has(item.id) ? upsertMap.get(item.id) : item));

    const seenIds = new Set(baseFiltered.map((item) => item.id));
    const prepended = [];

    for (const item of upsertMap.values()) {
      if (item?.id && !deleteSet.has(item.id) && !seenIds.has(item.id)) {
        prepended.push(item);
        seenIds.add(item.id);
      }
    }

    if (preserveUnseenPrev && Array.isArray(prevList)) {
      for (const item of prevList) {
        if (item?.id && !deleteSet.has(item.id) && !seenIds.has(item.id)) {
          prepended.push(item);
          seenIds.add(item.id);
        }
      }
    }

    return [...prepended, ...baseFiltered];
  };

  const folderDeletes =
    mutations?.folderDeletes instanceof Set ? mutations.folderDeletes : new Set();

  const mergedFolders = mergeCollection(
    hydrated.folders,
    prev?.folders,
    mutations?.folderUpserts,
    folderDeletes
  ).map((f) =>
    f.parentId && folderDeletes.has(f.parentId) ? { ...f, parentId: null } : f
  );

  const mergedNotes = mergeCollection(
    hydrated.notes,
    prev?.notes,
    mutations?.noteUpserts,
    mutations?.noteDeletes
  ).map((n) =>
    n.folderId && folderDeletes.has(n.folderId) ? { ...n, folderId: null } : n
  );

  const mergedDecks = mergeCollection(
    hydrated.decks,
    prev?.decks,
    mutations?.deckUpserts,
    mutations?.deckDeletes
  );

  const mergedQuizzes = mergeCollection(
    hydrated.quizzes,
    prev?.quizzes,
    mutations?.quizUpserts,
    mutations?.quizDeletes
  );

  return {
    ...hydrated,
    folders: mergedFolders,
    notes: mergedNotes,
    decks: mergedDecks,
    quizzes: mergedQuizzes,
  };
}

export function loadWorkspaceStore(isTrial = false, user = null) {
  if (!isTrial) {
    return createEmptyWorkspaceStore(user);
  }
  try {
    const raw = localStorage.getItem(TRIAL_STORAGE_KEY);
    if (!raw) return createInitialWorkspaceStore();
    const parsed = JSON.parse(raw);
    return { ...createInitialWorkspaceStore(), ...parsed, isTrialMode: true };
  } catch {
    return createInitialWorkspaceStore();
  }
}

export function saveWorkspaceStore(store) {
  if (!store?.isTrialMode) return;
  try {
    localStorage.setItem(TRIAL_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors in constrained environments
  }
}

/**
 * Calls a live backend API endpoint.
 * - For real users: returns server data or surfaces the real error (never injects fake demo data).
 * - For trial users (or offline fallback when explicitly allowed): falls back to fallbackFn().
 */
export async function syncWithServerOrLocal(
  path,
  options,
  fallbackFn,
  { allowFallback = false, localOnly = false } = {}
) {
  if (localOnly) {
    return { fromServer: false, ok: true, data: fallbackFn ? fallbackFn() : null };
  }
  try {
    const res = await apiFetch(path, options);
    if (res.status === 402) {
      return { quotaExceeded: true, status: 402 };
    }
    const json = await res.json().catch(() => null);
    if (res.ok && json && json.data !== undefined) {
      return { fromServer: true, ok: true, data: json.data };
    }
    if (!allowFallback) {
      return {
        fromServer: true,
        ok: false,
        status: res.status,
        message: json?.message || `Request failed (${res.status})`,
        data: json?.data ?? null,
      };
    }
  } catch (err) {
    if (!allowFallback) {
      return { fromServer: false, ok: false, message: err?.message || "Network error" };
    }
  }
  return { fromServer: false, ok: true, data: fallbackFn ? fallbackFn() : null };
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
