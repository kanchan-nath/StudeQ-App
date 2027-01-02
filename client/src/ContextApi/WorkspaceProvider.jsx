import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import WorkspaceContext from "./WorkspaceContext.js";
import useUser from "./useUser.js";
import {
  loadWorkspaceStore,
  saveWorkspaceStore,
  createInitialWorkspaceStore,
  createEmptyWorkspaceStore,
  hydrateWorkspaceFromServer,
  mergeHydratedWorkspaceState,
  syncWithServerOrLocal,
  applyCardGradeToStore,
  normalizeFolder,
  normalizeNote,
  normalizeDeck,
  normalizeOcclusion,
  normalizeQuiz,
  normalizeRagDoc,
  normalizePodcast,
  normalizeTimetableEvent,
  normalizeExamPlan,
  normalizeRoom,
  normalizeDoi,
} from "../lib/workspaceApi.js";
import { apiFetch } from "../lib/api.js";
import { connectSocket, getSocket } from "../lib/socket.js";
import {
  scoreQuizSubmission,
  buildLocalQuizCoaching,
  generateExamDayPlan,
  hasTrackedNoteFieldChanged,
  buildLocalNoteVersionSnapshot,
  sortNoteVersionsNewestFirst,
  buildFallbackMindMap,
  buildLocalSlideDeck,
  buildPrintableSlideDeckHtml,
} from "../lib/workspaceEngine.js";
import { buildNotePayloadFromCatalogPack } from "../lib/studyCatalog.js";
import {
  initNotificationAudioUnlock,
  isNotificationSoundEnabled,
  setNotificationSoundEnabled,
  playNotificationSound,
} from "../lib/notificationSound.js";
import {
  getEffectivePushPermission,
  initializePrivatePushPermission,
  requestPushPermissionWithGesture,
  dismissPushPermissionPrompt,
  showBrowserNotification,
} from "../lib/pushNotifications.js";
import {
  formatYmdLocal,
  addDaysYmd,
  resolveNextDateForWeekday,
  toUtcMs,
  expandTimetableClient,
  detectTimetableConflictsClient,
  findFreeSlotsClient,
  buildAutoScheduleClient,
  parseIcsClient,
} from "../lib/timetableEngine.js";
import { parseAnkiTsv, parseQuizletText } from "../lib/flashcardImportExport.js";

const DEFAULT_FOCUS_SECONDS = 25 * 60;
const ACTIVE_PDF_JOB_STORAGE_KEY = "studeq_active_pdf_job";
const ACTIVE_FLASHCARD_JOB_STORAGE_KEY = "studeq_active_flashcard_job";
const ACTIVE_RAG_JOB_STORAGE_KEY = "studeq_active_rag_job";

export default function WorkspaceProvider({ children, initialStore = null }) {
  const userCtx = useUser();
  const user = userCtx?.user || null;
  const isTrialUser = Boolean(user?.isTrial);

  const [store, setStore] = useState(() => {
    if (initialStore) return initialStore;
    return loadWorkspaceStore(isTrialUser, user);
  });
  const [activeCourse, setActiveCourse] = useState("All Courses");
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureMode, setCaptureMode] = useState("capture");
  const openCaptureModal = useCallback((mode = "capture") => {
    setCaptureMode(mode);
    setCaptureOpen(true);
  }, []);
  const [paywallState, setPaywallState] = useState({ open: false, reason: "" });
  const [synthesisJob, setSynthesisJob] = useState(null);
  const [flashcardJob, setFlashcardJob] = useState(null);
  const [ragJob, setRagJob] = useState(null);
  const [synthesisToast, setSynthesisToast] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(() => isNotificationSoundEnabled());
  const [pushPermission, setPushPermission] = useState(() => getEffectivePushPermission());
  const [showPushFallbackPrompt, setShowPushFallbackPrompt] = useState(false);
  const [errorState, setErrorState] = useState(null);
  const [latestSlideDeck, setLatestSlideDeck] = useState(null);
  const [timerSeconds, setTimerSeconds] = useState(DEFAULT_FOCUS_SECONDS);
  const [timerRunning, setTimerRunning] = useState(false);
  const [activeFocusBlockId, setActiveFocusBlockId] = useState(null);
  const [timerCompletedTick, setTimerCompletedTick] = useState(0);
  const [lastQuizResult, setLastQuizResult] = useState(null);
  const synthesisTimerRef = useRef(null);
  const synthesisJobRef = useRef(null);
  const flashcardJobRef = useRef(null);
  const ragJobRef = useRef(null);
  const activeFocusBlockRef = useRef(null);
  const activeFocusDurationRef = useRef(25);
  const updateTimetableEventRef = useRef(null);
  const hydrationSessionRef = useRef({
    epoch: 0,
    noteUpserts: new Map(),
    noteDeletes: new Set(),
    folderUpserts: new Map(),
    folderDeletes: new Set(),
    deckUpserts: new Map(),
    deckDeletes: new Set(),
    quizUpserts: new Map(),
    quizDeletes: new Set(),
  });

  const resetHydrationMutations = useCallback(() => {
    const nextEpoch = hydrationSessionRef.current.epoch + 1;
    hydrationSessionRef.current = {
      epoch: nextEpoch,
      noteUpserts: new Map(),
      noteDeletes: new Set(),
      folderUpserts: new Map(),
      folderDeletes: new Set(),
      deckUpserts: new Map(),
      deckDeletes: new Set(),
      quizUpserts: new Map(),
      quizDeletes: new Set(),
    };
    return nextEpoch;
  }, []);

  const recordNoteMutation = useCallback((type, noteOrId) => {
    const m = hydrationSessionRef.current;
    if (type === "delete") {
      m.noteDeletes.add(String(noteOrId));
      m.noteUpserts.delete(String(noteOrId));
    } else if (noteOrId?.id) {
      m.noteUpserts.set(noteOrId.id, noteOrId);
      m.noteDeletes.delete(noteOrId.id);
    }
  }, []);

  const recordFolderMutation = useCallback((type, folderOrId) => {
    const m = hydrationSessionRef.current;
    if (type === "delete") {
      m.folderDeletes.add(String(folderOrId));
      m.folderUpserts.delete(String(folderOrId));
    } else if (folderOrId?.id) {
      m.folderUpserts.set(folderOrId.id, folderOrId);
      m.folderDeletes.delete(folderOrId.id);
    }
  }, []);

  const recordDeckMutation = useCallback((type, deckOrId) => {
    const m = hydrationSessionRef.current;
    if (type === "delete") {
      m.deckDeletes.add(String(deckOrId));
      m.deckUpserts.delete(String(deckOrId));
    } else if (deckOrId?.id) {
      m.deckUpserts.set(deckOrId.id, deckOrId);
      m.deckDeletes.delete(deckOrId.id);
    }
  }, []);

  const recordQuizMutation = useCallback((type, quizOrId) => {
    const m = hydrationSessionRef.current;
    if (type === "delete") {
      m.quizDeletes.add(String(quizOrId));
      m.quizUpserts.delete(String(quizOrId));
    } else if (quizOrId?.id) {
      m.quizUpserts.set(quizOrId.id, quizOrId);
      m.quizDeletes.delete(quizOrId.id);
    }
  }, []);

  useEffect(() => {
    synthesisJobRef.current = synthesisJob;
  }, [synthesisJob]);

  useEffect(() => {
    flashcardJobRef.current = flashcardJob;
  }, [flashcardJob]);

  useEffect(() => {
    ragJobRef.current = ragJob;
  }, [ragJob]);

  const refreshWorkspace = useCallback(async () => {
    if (initialStore) return;
    if (!user) {
      resetHydrationMutations();
      setStore(createEmptyWorkspaceStore(null));
      return;
    }
    if (user.isTrial) {
      resetHydrationMutations();
      setStore(loadWorkspaceStore(true, user));
      return;
    }
    const epoch = resetHydrationMutations();
    setStore((prev) => ({
      ...(prev.isTrialMode ? createEmptyWorkspaceStore(user) : prev),
      isTrialMode: false,
      hydrating: true,
    }));
    const hydrated = await hydrateWorkspaceFromServer(user);
    if (hydrationSessionRef.current.epoch !== epoch) return;
    setStore((prev) => mergeHydratedWorkspaceState(prev, hydrated, hydrationSessionRef.current));
    if (hydrated?.hydrationError) {
      setErrorState({
        code: hydrated.hydrationStatus || "SYNC_ERROR",
        title: hydrated.hydrationStatus === 429 ? "High Traffic (Rate Limited)" : "Workspace Sync Failed",
        message: hydrated.hydrationError,
      });
    }
  }, [user, initialStore, resetHydrationMutations]);

  // Hydrate cleanly whenever authenticated user changes
  useEffect(() => {
    if (initialStore) return;
    let active = true;
    if (!user) {
      resetHydrationMutations();
      setStore(createEmptyWorkspaceStore(null));
      setActiveCourse("All Courses");
      setLatestSlideDeck(null);
      return undefined;
    }
    if (user.isTrial) {
      resetHydrationMutations();
      setStore(loadWorkspaceStore(true, user));
      return undefined;
    }
    const epoch = resetHydrationMutations();
    setStore({ ...createEmptyWorkspaceStore(user), hydrating: true });
    hydrateWorkspaceFromServer(user).then((hydrated) => {
      if (!active || hydrationSessionRef.current.epoch !== epoch) return;
      setStore((prev) =>
        mergeHydratedWorkspaceState(prev, hydrated, hydrationSessionRef.current, {
          preserveUnseenPrev: true,
        })
      );
      if (hydrated?.hydrationError) {
        setErrorState({
          code: hydrated.hydrationStatus || "SYNC_ERROR",
          title: hydrated.hydrationStatus === 429 ? "High Traffic (Rate Limited)" : "Workspace Sync Failed",
          message: hydrated.hydrationError,
        });
      }
    });
    return () => {
      active = false;
    };
  }, [user?.id, user?.isTrial, initialStore, resetHydrationMutations]);

  useEffect(() => {
    if (store?.isTrialMode) {
      saveWorkspaceStore(store);
    }
  }, [store]);

  useEffect(() => {
    if (!timerRunning) return undefined;
    const id = setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          setTimerCompletedTick((t) => t + 1);
          return DEFAULT_FOCUS_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    if (timerCompletedTick === 0) return;
    const blockId = activeFocusBlockRef.current;
    if (!blockId) return;
    const dur = activeFocusDurationRef.current || 25;
    setActiveFocusBlockId(null);
    activeFocusBlockRef.current = null;
    if (typeof updateTimetableEventRef.current === "function") {
      updateTimetableEventRef.current(blockId, {
        status: "completed",
        completedAt: new Date().toISOString(),
        actualDurationMin: dur,
      });
    }
    setStore((prev) => ({ ...prev, xp: (prev.xp || 0) + 15 }));
  }, [timerCompletedTick]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCaptureMode("search");
        setCaptureOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setCaptureOpen(false);
        setPaywallState({ open: false, reason: "" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    initNotificationAudioUnlock();
    return () => {
      if (synthesisTimerRef.current) clearTimeout(synthesisTimerRef.current);
    };
  }, []);

  // First-visit private page push permission auto-request + cache sync
  useEffect(() => {
    if (initialStore || !user || user.isTrial) {
      setShowPushFallbackPrompt(false);
      return undefined;
    }
    let active = true;
    initializePrivatePushPermission({ userId: user.id }).then((res) => {
      if (!active || !res) return;
      setPushPermission(res.status || getEffectivePushPermission());
      setShowPushFallbackPrompt(Boolean(res.needsGestureFallback));
    });
    return () => {
      active = false;
    };
  }, [user?.id, user?.isTrial, initialStore]);

  const toggleNotificationSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = setNotificationSoundEnabled(!prev);
      if (next) playNotificationSound("info", { force: true });
      return next;
    });
  }, []);

  const requestBrowserNotifications = useCallback(async () => {
    const result = await requestPushPermissionWithGesture({ userId: user?.id });
    setPushPermission(result);
    if (result !== "default") {
      setShowPushFallbackPrompt(false);
    }
    return result;
  }, [user?.id]);

  const dismissPushFallbackPrompt = useCallback(() => {
    dismissPushPermissionPrompt(user?.id || null);
    setPushPermission("dismissed");
    setShowPushFallbackPrompt(false);
  }, [user?.id]);

  const dismissSynthesisToast = useCallback(() => setSynthesisToast(null), []);

  const fetchNotifications = useCallback(async () => {
    if (initialStore || !user || user.isTrial) return;
    try {
      const res = await apiFetch("/api/notifications", { method: "GET" });
      if (!res?.ok) return;
      const payload = typeof res.json === "function" ? await res.json().catch(() => null) : res;
      const list = Array.isArray(payload?.data?.notifications) ? payload.data.notifications : [];
      setNotifications(list);
    } catch {
      // non-fatal notifications hydration
    }
  }, [user, initialStore]);

  const markNotificationRead = useCallback(
    async (id) => {
      setNotifications((prev) =>
        prev.map((n) => (String(n._id || n.id) === String(id) ? { ...n, read: true } : n))
      );
      if (initialStore || !user || user.isTrial) return;
      try {
        await apiFetch(`/api/notifications/${id}/read`, { method: "PATCH" });
      } catch {
        // non-fatal
      }
    },
    [user, initialStore]
  );

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (initialStore || !user || user.isTrial) return;
    try {
      await apiFetch("/api/notifications/read-all", { method: "PATCH" });
    } catch {
      // non-fatal
    }
  }, [user, initialStore]);

  const deleteNotification = useCallback(
    async (id) => {
      setNotifications((prev) => prev.filter((n) => String(n._id || n.id) !== String(id)));
      if (initialStore || !user || user.isTrial) return;
      try {
        await apiFetch(`/api/notifications/${id}`, { method: "DELETE" });
      } catch {
        // non-fatal
      }
    },
    [user, initialStore]
  );

  const clearNotifications = useCallback(async () => {
    setNotifications([]);
    if (initialStore || !user || user.isTrial) return;
    try {
      await apiFetch("/api/notifications", { method: "DELETE" });
    } catch {
      // non-fatal
    }
  }, [user, initialStore]);

  const visibleNotifications = useMemo(
    () => (initialStore || !user || user.isTrial ? [] : notifications),
    [initialStore, user, notifications]
  );

  const unreadNotificationsCount = useMemo(
    () => visibleNotifications.filter((n) => !n.read).length,
    [visibleNotifications]
  );

  const handlePdfJobCompleted = useCallback((payload = {}) => {
    try {
      sessionStorage.removeItem(ACTIVE_PDF_JOB_STORAGE_KEY);
    } catch {
      // ignore
    }
    const rawNote = payload.note;
    const normalized = rawNote ? normalizeNote(rawNote) : null;
    const noteId = payload.noteId || normalized?.id || null;
    const sourceLabel = payload.sourceType || synthesisJobRef.current?.sourceType || "PDF";
    const noteTitle =
      normalized?.title || payload.title || synthesisJobRef.current?.title || `${sourceLabel} Study Guide`;

    if (normalized) {
      setStore((prev) => ({
        ...prev,
        xp: prev.xp + 30,
        quota: {
          ...prev.quota,
          quizzesUsed: prev.quota.quizzesUsed + 1,
        },
        notes: [normalized, ...prev.notes.filter((n) => n.id !== normalized.id)],
      }));
    }

    const wasBackground = Boolean(synthesisJobRef.current?.background);
    setSynthesisJob(null);
    setSynthesisToast({
      id: payload.notification?._id || payload.jobId || `done-${Date.now()}`,
      type: "completed",
      title: `Study Suite Ready: ${noteTitle}`,
      message: payload.stats?.ocrTruncated
        ? `Synthesized Cornell Notes & Mind Map (OCR processed first ${payload.stats.ocrPagesProcessed} of ${payload.stats.numPages} scanned pages).`
        : `Your ${sourceLabel} has been synthesized into Cornell Notes and a Mind Map.`,
      noteId,
    });
    playNotificationSound("success");

    if (wasBackground || (typeof document !== "undefined" && document.hidden)) {
      showBrowserNotification({
        id: payload.notification?._id || payload.jobId || noteId,
        title: `StudeQ: ${noteTitle} Ready`,
        body: `Your ${sourceLabel} study suite is synthesized and ready to review.`,
        link: noteId ? `/notes/${noteId}` : "/notes",
      });
    }
  }, []);

  const handlePdfJobFailed = useCallback((payload = {}) => {
    try {
      sessionStorage.removeItem(ACTIVE_PDF_JOB_STORAGE_KEY);
    } catch {
      // ignore
    }
    const sourceLabel = payload.sourceType || synthesisJobRef.current?.sourceType || "PDF";
    const message = payload.message || payload.errorMessage || `${sourceLabel} synthesis failed.`;
    const title = payload.title || synthesisJobRef.current?.title || `${sourceLabel} Module`;
    const wasBackground = Boolean(synthesisJobRef.current?.background);

    setSynthesisJob(null);
    setErrorState({
      code: payload.errorCode || "SYNTHESIS_ERROR",
      title: `${sourceLabel} Synthesis Failed`,
      message,
    });
    setSynthesisToast({
      id: payload.notification?._id || payload.jobId || `fail-${Date.now()}`,
      type: "failed",
      title: `${sourceLabel} Synthesis Failed: ${title}`,
      message,
      noteId: null,
    });
    playNotificationSound("error");

    if (wasBackground || (typeof document !== "undefined" && document.hidden)) {
      showBrowserNotification({
        id: payload.notification?._id || payload.jobId,
        title: `StudeQ: ${title} Failed`,
        body: message,
        link: "/notes",
      });
    }
  }, []);

  const handleFlashcardJobCompleted = useCallback((payload = {}) => {
    try {
      sessionStorage.removeItem(ACTIVE_FLASHCARD_JOB_STORAGE_KEY);
    } catch {
      // ignore
    }
    const rawDeck = payload.deck;
    const normalized = rawDeck ? normalizeDeck(rawDeck) : null;
    const deckId = payload.deckId || normalized?.id || null;
    const sourceLabel = payload.sourceType || flashcardJobRef.current?.sourceType || "Topic";
    const deckTitle =
      normalized?.title || payload.title || flashcardJobRef.current?.title || "Flashcard Deck";
    const cardsCount = Number(payload.cardsGenerated || normalized?.cards?.length || 0);

    if (normalized) {
      setStore((prev) => ({
        ...prev,
        xp: prev.xp + 25,
        decks: [normalized, ...prev.decks.filter((d) => d.id !== normalized.id)],
      }));
    }

    setFlashcardJob(null);
    setSynthesisToast({
      id: payload.notification?._id || payload.jobId || `fc-done-${Date.now()}`,
      type: "completed",
      title: `Flashcards Ready: ${deckTitle}`,
      message: `Generated ${cardsCount || "your"} FSRS flashcards from ${sourceLabel}. Ready to study now.`,
      link: deckId ? `/flashcards/${deckId}/study` : "/flashcards",
      ctaLabel: "Study Flashcards",
    });
    playNotificationSound("success");

    if (typeof document !== "undefined" && document.hidden) {
      showBrowserNotification({
        id: payload.notification?._id || payload.jobId || deckId,
        title: `StudeQ: ${deckTitle} Ready`,
        body: `${cardsCount || "Your"} flashcards from ${sourceLabel} are ready to review.`,
        link: deckId ? `/flashcards/${deckId}/study` : "/flashcards",
      });
    }
  }, []);

  const handleFlashcardJobFailed = useCallback((payload = {}) => {
    try {
      sessionStorage.removeItem(ACTIVE_FLASHCARD_JOB_STORAGE_KEY);
    } catch {
      // ignore
    }
    const sourceLabel = payload.sourceType || flashcardJobRef.current?.sourceType || "Flashcards";
    const message = payload.message || payload.errorMessage || "Flashcard generation failed.";
    const title = payload.title || flashcardJobRef.current?.title || "Flashcard Deck";

    setFlashcardJob(null);
    setErrorState({
      code: payload.errorCode || "FLASHCARD_GEN_ERROR",
      title: "Flashcard Generation Failed",
      message,
    });
    setSynthesisToast({
      id: payload.notification?._id || payload.jobId || `fc-fail-${Date.now()}`,
      type: "failed",
      title: `Flashcards Failed: ${title}`,
      message,
      link: "/flashcards",
      ctaLabel: "Open Flashcards Hub",
    });
    playNotificationSound("error");

    if (typeof document !== "undefined" && document.hidden) {
      showBrowserNotification({
        id: payload.notification?._id || payload.jobId,
        title: `StudeQ: ${title} Failed`,
        body: `${sourceLabel}: ${message}`,
        link: "/flashcards",
      });
    }
  }, []);

  const handleRagJobCompleted = useCallback((payload = {}) => {
    try {
      sessionStorage.removeItem(ACTIVE_RAG_JOB_STORAGE_KEY);
    } catch {
      // ignore
    }
    const rawDoc = payload.document;
    const normalized = rawDoc ? normalizeRagDoc(rawDoc) : null;
    const docId = payload.docId || normalized?.id || null;
    const sourceLabel = payload.sourceType || ragJobRef.current?.sourceType || "PDF";
    const docTitle =
      normalized?.title || payload.title || ragJobRef.current?.title || "RAG Notebook";

    if (normalized) {
      setStore((prev) => ({
        ...prev,
        xp: prev.xp + 20,
        quota: {
          ...prev.quota,
          ragDocsUsed: prev.ragDocs.some((d) => d.id === normalized.id)
            ? prev.ragDocs.length
            : prev.ragDocs.length + 1,
        },
        ragDocs: [normalized, ...prev.ragDocs.filter((d) => d.id !== normalized.id)],
      }));
    }

    setRagJob(null);
    setSynthesisToast({
      id: payload.notification?._id || payload.jobId || `rag-done-${Date.now()}`,
      type: "completed",
      title: `Notebook Source Indexed: ${docTitle}`,
      message: `Your ${sourceLabel} source is indexed and ready for strictly grounded Q&A.`,
      link: docId ? `/rag/${docId}` : "/rag",
      ctaLabel: "Open Notebook",
    });
    playNotificationSound("success");

    if (typeof document !== "undefined" && document.hidden) {
      showBrowserNotification({
        id: payload.notification?._id || payload.jobId || docId,
        title: `StudeQ: ${docTitle} Indexed`,
        body: `Your ${sourceLabel} source is ready in RAG Notebook.`,
        link: docId ? `/rag/${docId}` : "/rag",
      });
    }
  }, []);

  const handleRagJobFailed = useCallback((payload = {}) => {
    try {
      sessionStorage.removeItem(ACTIVE_RAG_JOB_STORAGE_KEY);
    } catch {
      // ignore
    }
    const sourceLabel = payload.sourceType || ragJobRef.current?.sourceType || "Source";
    const message = payload.message || payload.errorMessage || "RAG source indexing failed.";
    const title = payload.title || ragJobRef.current?.title || "RAG Notebook";

    setRagJob(null);
    setErrorState({
      code: payload.errorCode || "RAG_INDEX_ERROR",
      title: "Notebook Indexing Failed",
      message,
    });
    setSynthesisToast({
      id: payload.notification?._id || payload.jobId || `rag-fail-${Date.now()}`,
      type: "failed",
      title: `Indexing Failed: ${title}`,
      message,
      link: "/rag",
      ctaLabel: "Open RAG Notebooks",
    });
    playNotificationSound("error");

    if (typeof document !== "undefined" && document.hidden) {
      showBrowserNotification({
        id: payload.notification?._id || payload.jobId,
        title: `StudeQ: ${title} Indexing Failed`,
        body: `${sourceLabel}: ${message}`,
        link: "/rag",
      });
    }
  }, []);

  // Hydrate persisted notifications & recover any active queued synthesis / flashcard / RAG jobs after refresh/reopen
  useEffect(() => {
    if (initialStore || !user || user.isTrial) {
      return undefined;
    }

    let active = true;
    apiFetch("/api/notifications", { method: "GET" })
      .then(async (res) => {
        if (!active || !res?.ok) return;
        const payload = typeof res.json === "function" ? await res.json().catch(() => null) : res;
        const list = Array.isArray(payload?.data?.notifications) ? payload.data.notifications : [];
        if (active) setNotifications(list);
      })
      .catch(() => {});

    let savedJobId;
    let savedFlashcardJobId;
    let savedRagJobId;
    try {
      savedJobId = sessionStorage.getItem(ACTIVE_PDF_JOB_STORAGE_KEY);
      savedFlashcardJobId = sessionStorage.getItem(ACTIVE_FLASHCARD_JOB_STORAGE_KEY);
      savedRagJobId = sessionStorage.getItem(ACTIVE_RAG_JOB_STORAGE_KEY);
    } catch {
      savedJobId = null;
      savedFlashcardJobId = null;
      savedRagJobId = null;
    }

    if (savedJobId) {
      apiFetch(`/api/capture/jobs/${savedJobId}`, { method: "GET" })
        .then(async (res) => {
          if (!active || !res?.ok) return;
          const payload = typeof res.json === "function" ? await res.json().catch(() => null) : res;
          const job = payload?.data;
          if (!job) return;
          if (job.status === "queued" || job.status === "processing") {
            setSynthesisJob({
              jobId: job.jobId,
              title: job.title,
              sourceType: job.sourceType || "PDF",
              course: job.course,
              stage: job.stage || "queued",
              progress: Number(job.progress || 5),
              stageMeta: job.stageMeta || `Processing ${job.sourceType || "PDF"} in background`,
              background: true,
            });
          } else {
            try {
              sessionStorage.removeItem(ACTIVE_PDF_JOB_STORAGE_KEY);
            } catch {
              // ignore
            }
          }
        })
        .catch(() => {});
    }

    if (savedFlashcardJobId) {
      apiFetch(`/api/flashcards/jobs/${savedFlashcardJobId}`, { method: "GET" })
        .then(async (res) => {
          if (!active || !res?.ok) return;
          const payload = typeof res.json === "function" ? await res.json().catch(() => null) : res;
          const job = payload?.data;
          if (!job) return;
          if (job.status === "queued" || job.status === "processing") {
            setFlashcardJob({
              jobId: job.jobId,
              title: job.title,
              sourceType: job.sourceType || "Topic",
              course: job.course,
              stage: job.stage || "queued",
              progress: Number(job.progress || 10),
              stageMeta: job.stageMeta || `Generating flashcards from ${job.sourceType || "Topic"}...`,
            });
          } else {
            try {
              sessionStorage.removeItem(ACTIVE_FLASHCARD_JOB_STORAGE_KEY);
            } catch {
              // ignore
            }
          }
        })
        .catch(() => {});
    }

    if (savedRagJobId) {
      apiFetch(`/api/rag/jobs/${savedRagJobId}`, { method: "GET" })
        .then(async (res) => {
          if (!active || !res?.ok) return;
          const payload = typeof res.json === "function" ? await res.json().catch(() => null) : res;
          const job = payload?.data;
          if (!job) return;
          if (job.status === "queued" || job.status === "processing") {
            setRagJob({
              jobId: job.jobId,
              title: job.title,
              sourceType: job.sourceType || "PDF",
              course: job.course,
              stage: job.stage || "queued",
              progress: Number(job.progress || 10),
              stageMeta: job.stageMeta || `Indexing ${job.sourceType || "PDF"} in background...`,
            });
          } else {
            try {
              sessionStorage.removeItem(ACTIVE_RAG_JOB_STORAGE_KEY);
            } catch {
              // ignore
            }
          }
        })
        .catch(() => {});
    }

    try {
      connectSocket();
    } catch {
      // non-fatal socket init in isolated test environments
    }
    const socket = getSocket();
    if (!socket) return () => { active = false; };

    const onProgress = (payload = {}) => {
      setSynthesisJob((prev) => {
        if (prev && prev.jobId && payload.jobId && prev.jobId !== payload.jobId) return prev;
        const nextSource = payload.sourceType || prev?.sourceType || "PDF";
        return {
          ...(prev || { background: false }),
          jobId: payload.jobId || prev?.jobId,
          title: payload.title || prev?.title || `${nextSource} Study Guide`,
          sourceType: nextSource,
          course: payload.course || prev?.course || "General",
          stage: payload.stage || prev?.stage || "processing",
          progress: Number(payload.progress ?? prev?.progress ?? 15),
          stageMeta: payload.stageMeta || prev?.stageMeta || `Processing ${nextSource}...`,
        };
      });
    };

    const onCompleted = (payload = {}) => {
      handlePdfJobCompleted(payload);
    };

    const onFailed = (payload = {}) => {
      handlePdfJobFailed(payload);
    };

    const onFlashcardProgress = (payload = {}) => {
      setFlashcardJob((prev) => {
        if (prev && prev.jobId && payload.jobId && prev.jobId !== payload.jobId) return prev;
        const nextSource = payload.sourceType || prev?.sourceType || "Topic";
        return {
          ...(prev || {}),
          jobId: payload.jobId || prev?.jobId,
          title: payload.title || prev?.title || "Flashcard Deck",
          sourceType: nextSource,
          course: payload.course || prev?.course || "General",
          stage: payload.stage || prev?.stage || "generating_cards",
          progress: Number(payload.progress ?? prev?.progress ?? 20),
          stageMeta: payload.stageMeta || prev?.stageMeta || `Generating flashcards from ${nextSource}...`,
        };
      });
    };

    const onFlashcardCompleted = (payload = {}) => {
      handleFlashcardJobCompleted(payload);
    };

    const onFlashcardFailed = (payload = {}) => {
      handleFlashcardJobFailed(payload);
    };

    const onRagProgress = (payload = {}) => {
      setRagJob((prev) => {
        if (prev && prev.jobId && payload.jobId && prev.jobId !== payload.jobId) return prev;
        const nextSource = payload.sourceType || prev?.sourceType || "PDF";
        return {
          ...(prev || {}),
          jobId: payload.jobId || prev?.jobId,
          title: payload.title || prev?.title || "RAG Notebook",
          sourceType: nextSource,
          course: payload.course || prev?.course || "General",
          stage: payload.stage || prev?.stage || "indexing",
          progress: Number(payload.progress ?? prev?.progress ?? 20),
          stageMeta: payload.stageMeta || prev?.stageMeta || `Indexing ${nextSource} source...`,
        };
      });
    };

    const onRagCompleted = (payload = {}) => {
      handleRagJobCompleted(payload);
    };

    const onRagFailed = (payload = {}) => {
      handleRagJobFailed(payload);
    };

    const onNotification = (notif) => {
      if (!notif) return;
      const notifId = String(notif._id || notif.id || `n-${Date.now()}`);
      setNotifications((prev) => [
        notif,
        ...prev.filter((n) => String(n._id || n.id) !== notifId),
      ]);
      playNotificationSound(notif.type || "info");
      if (typeof document !== "undefined" && document.hidden) {
        showBrowserNotification({
          id: notifId,
          title: notif.title || "StudeQ Alert",
          body: notif.message || "",
          link: notif.link || "/dashboard",
        });
      }
    };

    socket.on("synthesis:progress", onProgress);
    socket.on("synthesis:completed", onCompleted);
    socket.on("synthesis:failed", onFailed);
    socket.on("flashcard:progress", onFlashcardProgress);
    socket.on("flashcard:completed", onFlashcardCompleted);
    socket.on("flashcard:failed", onFlashcardFailed);
    socket.on("rag:progress", onRagProgress);
    socket.on("rag:completed", onRagCompleted);
    socket.on("rag:failed", onRagFailed);
    const onRoomUpdated = (payload = {}) => {
      if (!payload?.room) return;
      const normalized = normalizeRoom(payload.room, user?.name || "You");
      setStore((prev) => {
        const exists = prev.studyRooms.some((r) => r.id === normalized.id);
        return {
          ...prev,
          studyRooms: exists
            ? prev.studyRooms.map((r) => (r.id === normalized.id ? normalized : r))
            : [normalized, ...prev.studyRooms],
        };
      });
    };

    const onRoomDeletedOrKicked = (payload = {}) => {
      const key = payload?.roomKey || payload?.roomId;
      if (!key) return;
      setStore((prev) => ({
        ...prev,
        studyRooms: prev.studyRooms.filter((r) => r.id !== key),
      }));
      setSynthesisToast({
        id: `room-evict-${Date.now()}`,
        type: "failed",
        title: payload.banned ? "Removed from Study Room" : "Study Room Closed",
        message: payload.message || "You are no longer in this study room.",
        link: "/rooms",
        ctaLabel: "Back to Rooms",
      });
    };

    const onRoomHostChanged = (payload = {}) => {
      if (!payload?.newHostName) return;
      setSynthesisToast({
        id: `room-host-${Date.now()}`,
        type: "completed",
        title: "New Room Host Assigned",
        message: `${payload.newHostName} is now the host of this study room.`,
        link: payload.roomKey ? `/rooms/${payload.roomKey}` : "/rooms",
        ctaLabel: "Open Room",
      });
    };

    const onTimetableReminder = (payload) => {
      if (!payload) return;
      const notif = {
        id: payload.id || `tt-rem-${Date.now()}`,
        type: "timetable_reminder",
        title: payload.title || "Upcoming Study Block",
        body: payload.body || "Your scheduled study block starts soon.",
        link: "/timetable",
        ctaLabel: "Open Timetable",
        read: false,
        createdAt: payload.createdAt || new Date().toISOString(),
      };
      setNotifications((prev) => [notif, ...prev].slice(0, 50));
      if (isNotificationSoundEnabled()) {
        playNotificationSound();
      }
    };

    socket.on("notification:new", onNotification);
    socket.on("timetable:reminder", onTimetableReminder);
    socket.on("room:updated", onRoomUpdated);
    socket.on("room:deleted", onRoomDeletedOrKicked);
    socket.on("room:kicked", onRoomDeletedOrKicked);
    socket.on("room:host_changed", onRoomHostChanged);

    return () => {
      active = false;
      socket.off("synthesis:progress", onProgress);
      socket.off("synthesis:completed", onCompleted);
      socket.off("synthesis:failed", onFailed);
      socket.off("flashcard:progress", onFlashcardProgress);
      socket.off("flashcard:completed", onFlashcardCompleted);
      socket.off("flashcard:failed", onFlashcardFailed);
      socket.off("rag:progress", onRagProgress);
      socket.off("rag:completed", onRagCompleted);
      socket.off("rag:failed", onRagFailed);
      socket.off("notification:new", onNotification);
      socket.off("timetable:reminder", onTimetableReminder);
      socket.off("room:updated", onRoomUpdated);
      socket.off("room:deleted", onRoomDeletedOrKicked);
      socket.off("room:kicked", onRoomDeletedOrKicked);
      socket.off("room:host_changed", onRoomHostChanged);
    };
  }, [
    user?.id,
    user?.isTrial,
    initialStore,
    fetchNotifications,
    handlePdfJobCompleted,
    handlePdfJobFailed,
    handleFlashcardJobCompleted,
    handleFlashcardJobFailed,
    handleRagJobCompleted,
    handleRagJobFailed,
  ]);

  // Polling safety net while a queued PDF job is active (covers socket reconnects / tab sleep)
  useEffect(() => {
    const activeJobId = synthesisJob?.jobId;
    if (!activeJobId || initialStore || !user || user.isTrial) return undefined;

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await apiFetch(`/api/capture/jobs/${activeJobId}`, { method: "GET" });
        if (cancelled || !res?.ok) return;
        const payload = typeof res.json === "function" ? await res.json().catch(() => null) : res;
        const job = payload?.data;
        if (!job) return;
        if (job.status === "completed") {
          await refreshWorkspace();
          await fetchNotifications();
          handlePdfJobCompleted({
            jobId: job.jobId,
            noteId: job.noteId,
            title: job.title,
            stats: {
              numPages: job.numPages,
              ocrApplied: job.ocrApplied,
              ocrPagesProcessed: job.ocrPagesProcessed,
              ocrTruncated: job.ocrTruncated,
            },
          });
        } else if (job.status === "failed") {
          await fetchNotifications();
          handlePdfJobFailed({
            jobId: job.jobId,
            title: job.title,
            errorCode: job.errorCode,
            message: job.errorMessage,
          });
        } else {
          setSynthesisJob((prev) =>
            prev && prev.jobId === activeJobId
              ? {
                  ...prev,
                  stage: job.stage || prev.stage,
                  progress: Number(job.progress ?? prev.progress),
                  stageMeta: job.stageMeta || prev.stageMeta,
                }
              : prev
          );
        }
      } catch {
        // non-fatal poll hiccup
      }
    };

    const id = setInterval(poll, 2500);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [synthesisJob?.jobId, initialStore, user, refreshWorkspace, fetchNotifications, handlePdfJobCompleted, handlePdfJobFailed]);

  // Polling safety net while a queued flashcard job is active (covers socket reconnects / tab sleep)
  useEffect(() => {
    const activeJobId = flashcardJob?.jobId;
    if (!activeJobId || initialStore || !user || user.isTrial) return undefined;

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await apiFetch(`/api/flashcards/jobs/${activeJobId}`, { method: "GET" });
        if (cancelled || !res?.ok) return;
        const payload = typeof res.json === "function" ? await res.json().catch(() => null) : res;
        const job = payload?.data;
        if (!job) return;
        if (job.status === "completed") {
          await refreshWorkspace();
          await fetchNotifications();
          handleFlashcardJobCompleted({
            jobId: job.jobId,
            deckId: job.deckId,
            title: job.title,
            sourceType: job.sourceType,
            cardsGenerated: job.cardsGenerated,
          });
        } else if (job.status === "failed") {
          await fetchNotifications();
          handleFlashcardJobFailed({
            jobId: job.jobId,
            title: job.title,
            sourceType: job.sourceType,
            errorCode: job.errorCode,
            message: job.errorMessage,
          });
        } else {
          setFlashcardJob((prev) =>
            prev && prev.jobId === activeJobId
              ? {
                  ...prev,
                  stage: job.stage || prev.stage,
                  progress: Number(job.progress ?? prev.progress),
                  stageMeta: job.stageMeta || prev.stageMeta,
                }
              : prev
          );
        }
      } catch {
        // non-fatal poll hiccup
      }
    };

    const id = setInterval(poll, 2500);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [
    flashcardJob?.jobId,
    initialStore,
    user,
    refreshWorkspace,
    fetchNotifications,
    handleFlashcardJobCompleted,
    handleFlashcardJobFailed,
  ]);

  // Polling safety net while a queued RAG indexing job is active
  useEffect(() => {
    const activeJobId = ragJob?.jobId;
    if (!activeJobId || initialStore || !user || user.isTrial) return undefined;

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await apiFetch(`/api/rag/jobs/${activeJobId}`, { method: "GET" });
        if (cancelled || !res?.ok) return;
        const payload = typeof res.json === "function" ? await res.json().catch(() => null) : res;
        const job = payload?.data;
        if (!job) return;
        if (job.status === "completed") {
          await refreshWorkspace();
          await fetchNotifications();
          handleRagJobCompleted({
            jobId: job.jobId,
            docId: job.docId,
            title: job.title,
            sourceType: job.sourceType,
          });
        } else if (job.status === "failed") {
          await fetchNotifications();
          handleRagJobFailed({
            jobId: job.jobId,
            title: job.title,
            sourceType: job.sourceType,
            errorCode: job.errorCode,
            message: job.errorMessage,
          });
        } else {
          setRagJob((prev) =>
            prev && prev.jobId === activeJobId
              ? {
                  ...prev,
                  stage: job.stage || prev.stage,
                  progress: Number(job.progress ?? prev.progress),
                  stageMeta: job.stageMeta || prev.stageMeta,
                }
              : prev
          );
        }
      } catch {
        // non-fatal poll hiccup
      }
    };

    const id = setInterval(poll, 2500);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [
    ragJob?.jobId,
    initialStore,
    user,
    refreshWorkspace,
    fetchNotifications,
    handleRagJobCompleted,
    handleRagJobFailed,
  ]);

  const totalDueCards = useMemo(() => {
    return (store.decks || []).reduce((sum, deck) => sum + Number(deck.dueCount || 0), 0);
  }, [store.decks]);

  const toggleTimer = useCallback(() => setTimerRunning((r) => !r), []);
  const resetTimer = useCallback(() => {
    setTimerRunning(false);
    setTimerSeconds(DEFAULT_FOCUS_SECONDS);
    setActiveFocusBlockId(null);
    activeFocusBlockRef.current = null;
  }, []);

  const resolveCourse = useCallback(
    (course) => {
      if (course && course !== "All Courses") return course;
      if (store.preferences?.courses?.length) return store.preferences.courses[0];
      return "General";
    },
    [store.preferences?.courses]
  );

  // --- Section 1: Dashboard & Universal Capture ---
  const synthesizeMaterial = useCallback(
    async ({
      sourceType = "PDF",
      title = "",
      rawText = "",
      file = null,
      files = null,
      sourceUrl = "",
      depth = "standard",
      focusNotes = "",
      course = "All Courses",
    }) => {
      const targetCourse = resolveCourse(course);
      if (
        store.isTrialMode &&
        store.quota.planId === "free" &&
        store.quota.quizzesUsed >= store.quota.quizzesLimit
      ) {
        setPaywallState({
          open: true,
          reason: `Free Tier limit reached (${store.quota.quizzesUsed}/${store.quota.quizzesLimit} syntheses used). Upgrade to unlock unlimited AI generation.`,
        });
        return { blockedByQuota: true };
      }

      const fileList = Array.isArray(files) && files.length > 0 ? files : file ? [file] : [];
      const firstFile = fileList[0] || null;
      const fileTitle = firstFile?.name
        ? firstFile.name.replace(/\.(pdf|png|jpe?g|webp|mp3|wav|m4a|mp4|webm|ogg|flac)$/i, "").trim()
        : "";
      const cleanTitle =
        title.trim() ||
        fileTitle ||
        (rawText.trim() ? rawText.trim().slice(0, 48) : `${sourceType} Synthesis Session`);

      setSynthesisJob({
        title: cleanTitle,
        sourceType,
        course: targetCourse,
        stage: "queued",
        progress: 12,
        stageMeta: `Starting ${sourceType} synthesis...`,
        background: false,
      });

      const nowIso = new Date().toISOString();
      const localNoteId = `note-${Date.now()}`;
      const localNote = normalizeNote({
        id: localNoteId,
        title: cleanTitle,
        course: targetCourse,
        sourceType,
        folderId: null,
        createdAt: nowIso,
        updatedAtIso: nowIso,
        lastAccessedAt: nowIso,
        updatedAt: "Just now",
        retentionScore: 95,
        isPinned: false,
        content: rawText.trim(),
        summary:
          rawText.trim() ||
          `AI-synthesized ${sourceType} study guide with Cornell cues, bionic highlights, and linked recall questions.`,
        cues: [`Core thesis of ${cleanTitle}?`, "Key mechanisms & exceptions?"],
        sections: [
          {
            heading: "Synthesized Overview",
            body:
              rawText.trim() ||
              `${cleanTitle} organized for high-yield active recall with grounded evidence chips.`,
            highlight: cleanTitle.split(" ")[0] || "Overview",
          },
        ],
        keyTakeaway: `${cleanTitle} ready for active recall and FSRS scheduling.`,
        versions: [],
        mindMap: {
          center: cleanTitle,
          nodes: [
            { id: "n-a", label: "Core Principle", branch: "Foundation", detail: "Primary concept extracted automatically." },
            { id: "n-b", label: "Exam Trap", branch: "Remediation", detail: "Watch boundary conditions and rate limits." },
          ],
        },
      });

      let requestOptions;
      if (fileList.length > 0) {
        const fd = new FormData();
        if (sourceType === "Photo OCR") {
          fileList.forEach((f) => fd.append("files", f));
        } else {
          fd.append("file", fileList[0]);
        }
        fd.append("title", cleanTitle);
        fd.append("sourceType", sourceType);
        fd.append("course", targetCourse);
        if (rawText.trim()) fd.append("rawText", rawText.trim());
        requestOptions = { method: "POST", body: fd };
      } else {
        requestOptions = {
          method: "POST",
          body: JSON.stringify({
            title: cleanTitle,
            sourceType,
            rawText: rawText.trim() || (sourceType === "Topic" ? cleanTitle : undefined),
            sourceUrl: sourceUrl?.trim() || undefined,
            depth: sourceType === "Topic" ? depth : undefined,
            focusNotes: sourceType === "Topic" && focusNotes?.trim() ? focusNotes.trim() : undefined,
            course: targetCourse,
          }),
        };
      }

      const res = await syncWithServerOrLocal(
        "/api/capture/synthesize",
        requestOptions,
        () => ({ note: localNote }),
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );

      if (res.quotaExceeded) {
        setSynthesisJob(null);
        setPaywallState({ open: true, reason: "Server quota exceeded (402). Upgrade to continue." });
        return { blockedByQuota: true };
      }

      if (!res.ok) {
        setSynthesisJob(null);
        setErrorState({ code: res.status || "ERROR", title: "Synthesis Failed", message: res.message });
        return { error: res.message };
      }

      // Dedicated BullMQ Queued Pipelines (PDF, Photo OCR, YouTube, Audio Rec -> 202 Accepted)
      if (res.fromServer && res.data?.status === "queued" && res.data?.jobId) {
        const queuedSource = res.data.sourceType || sourceType;
        try {
          sessionStorage.setItem(ACTIVE_PDF_JOB_STORAGE_KEY, res.data.jobId);
        } catch {
          // ignore storage quota errors
        }
        setSynthesisJob({
          jobId: res.data.jobId,
          title: res.data.title || cleanTitle,
          sourceType: queuedSource,
          course: res.data.course || targetCourse,
          stage: "queued",
          progress: 8,
          stageMeta: `Queued for ${queuedSource} synthesis pipeline`,
          background: false,
        });
        return { queued: true, jobId: res.data.jobId };
      }

      const normalized = res.fromServer
        ? normalizeNote(res.data?.note || res.data)
        : localNote;

      const applyNote = () => {
        if (normalized) recordNoteMutation("upsert", normalized);
        setStore((prev) => ({
          ...prev,
          xp: prev.xp + 30,
          quota: {
            ...prev.quota,
            quizzesUsed: prev.quota.quizzesUsed + 1,
          },
          notes: [normalized, ...prev.notes.filter((n) => n.id !== normalized.id)],
        }));
        setSynthesisJob(null);
      };

      if (res.fromServer) {
        applyNote();
      } else {
        await new Promise((resolve) => {
          synthesisTimerRef.current = setTimeout(() => {
            applyNote();
            resolve();
          }, 300);
        });
      }

      return { id: normalized.id, note: normalized };
    },
    [store.isTrialMode, store.quota, resolveCourse, initialStore, recordNoteMutation]
  );

  // --- Section 2: Notes & Mind Maps ---
  const createManualNote = useCallback(
    async ({
      title = "",
      course = "All Courses",
      summary = "",
      content = "",
      cues = [],
      sections = [],
      keyTakeaway = "",
      folderId = null,
    } = {}) => {
      const cleanTitle = String(title || "").trim();
      if (!cleanTitle) {
        return { ok: false, error: "Title is required", status: 400 };
      }

      const targetCourse = resolveCourse(course);
      const cleanSummary = String(summary || "").trim();
      const cleanContent = String(content || "").trim();
      const cleanCues = (Array.isArray(cues) ? cues : [])
        .map((c) => String(c || "").trim())
        .filter(Boolean);
      const cleanSections = (Array.isArray(sections) ? sections : [])
        .map((s) => ({
          heading: String(s?.heading || "").trim(),
          body: String(s?.body || "").trim(),
          highlight: String(s?.highlight || "").trim(),
        }))
        .filter((s) => s.heading && s.body);
      const cleanKeyTakeaway = String(keyTakeaway || "").trim();
      const targetFolderId = folderId ? String(folderId) : null;
      const nowIso = new Date().toISOString();

      const localNote = normalizeNote({
        id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: cleanTitle,
        course: targetCourse,
        sourceType: "Manual",
        folderId: targetFolderId,
        summary: cleanSummary || (cleanContent ? cleanContent.slice(0, 180) : ""),
        content: cleanContent,
        cues: cleanCues,
        sections: cleanSections,
        keyTakeaway: cleanKeyTakeaway,
        retentionScore: 92,
        isPinned: false,
        createdAt: nowIso,
        updatedAtIso: nowIso,
        lastAccessedAt: nowIso,
        updatedAt: "Just now",
        versions: [],
        mindMap: { center: cleanTitle, nodes: [] },
      });

      const requestBody = {
        title: cleanTitle,
        course: targetCourse,
        summary: cleanSummary,
        content: cleanContent,
        cues: cleanCues,
        sections: cleanSections,
        keyTakeaway: cleanKeyTakeaway,
        ...(targetFolderId ? { folderId: targetFolderId } : {}),
      };

      const res = await syncWithServerOrLocal(
        "/api/notes",
        { method: "POST", body: JSON.stringify(requestBody) },
        () => localNote,
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );

      if (res.quotaExceeded) {
        setPaywallState({ open: true, reason: "Credits exhausted for creating notes." });
        return { ok: false, blockedByQuota: true, status: 402, error: "Credits exhausted" };
      }

      if (!res.ok) {
        const msg = res.message || "Could not create note";
        setErrorState({ code: res.status || "ERROR", title: "Create Note Failed", message: msg });
        return { ok: false, error: msg, status: res.status };
      }

      let saved = res.fromServer ? normalizeNote(res.data?.note || res.data) : localNote;

      if (res.fromServer && targetFolderId && saved && saved.folderId !== targetFolderId) {
        const moveRes = await syncWithServerOrLocal(
          `/api/notes/${saved.id}/move`,
          { method: "PATCH", body: JSON.stringify({ folderId: targetFolderId }) },
          null,
          { allowFallback: false }
        );
        if (moveRes.ok && moveRes.data) {
          saved = normalizeNote(moveRes.data);
        }
      }

      if (saved) {
        recordNoteMutation("upsert", saved);
        setStore((prev) => ({
          ...prev,
          notes: [saved, ...(prev.notes || []).filter((n) => n.id !== saved.id)],
        }));
      }
      return { ok: true, id: saved?.id, note: saved };
    },
    [resolveCourse, store.isTrialMode, initialStore, recordNoteMutation]
  );

  const updateNote = useCallback(
    async (noteId, updates = {}) => {
      const existing = (store.notes || []).find((n) => n.id === noteId);
      if (!existing) {
        const msg = "Note not found";
        if (!store.isTrialMode && !initialStore) {
          setErrorState({ code: 404, title: "Update Note Failed", message: msg });
        }
        return { ok: false, error: msg, status: 404 };
      }

      const sanitized = {};
      if (updates.title !== undefined) {
        const cleanTitle = String(updates.title || "").trim();
        if (!cleanTitle) {
          return { ok: false, error: "Title is required", status: 400 };
        }
        sanitized.title = cleanTitle;
      }
      if (updates.course !== undefined) {
        sanitized.course = resolveCourse(updates.course);
      }
      if (updates.summary !== undefined) {
        sanitized.summary = String(updates.summary || "").trim();
      }
      if (updates.content !== undefined) {
        sanitized.content = String(updates.content || "").trim();
      }
      if (updates.cues !== undefined) {
        sanitized.cues = (Array.isArray(updates.cues) ? updates.cues : [])
          .map((c) => String(c || "").trim())
          .filter(Boolean);
      }
      if (updates.sections !== undefined) {
        sanitized.sections = (Array.isArray(updates.sections) ? updates.sections : [])
          .map((s) => ({
            heading: String(s?.heading || "").trim(),
            body: String(s?.body || "").trim(),
            highlight: String(s?.highlight || "").trim(),
          }))
          .filter((s) => s.heading && s.body);
      }
      if (updates.keyTakeaway !== undefined) {
        sanitized.keyTakeaway = String(updates.keyTakeaway || "").trim();
      }

      const hasBodyUpdates = Object.keys(sanitized).length > 0;
      const hasFolderUpdate = updates.folderId !== undefined;

      const buildLocalUpdated = () => {
        const nowIso = new Date().toISOString();
        const nextVersions = [...(existing.versions || [])];
        if (hasTrackedNoteFieldChanged(existing, sanitized)) {
          nextVersions.push(buildLocalNoteVersionSnapshot(existing, "manual_edit"));
        }
        return normalizeNote({
          ...existing,
          ...sanitized,
          ...(hasFolderUpdate ? { folderId: updates.folderId ? String(updates.folderId) : null } : {}),
          versions: nextVersions.slice(-20),
          updatedAt: "Just now",
          updatedAtIso: nowIso,
          lastAccessedAt: nowIso,
        });
      };

      let saved = existing;
      if (hasBodyUpdates || !hasFolderUpdate) {
        const res = await syncWithServerOrLocal(
          `/api/notes/${noteId}`,
          { method: "PATCH", body: JSON.stringify(sanitized) },
          buildLocalUpdated,
          {
            allowFallback: store.isTrialMode || Boolean(initialStore),
            localOnly: store.isTrialMode || Boolean(initialStore),
          }
        );
        if (res.quotaExceeded) {
          setPaywallState({ open: true, reason: "Credits exhausted for updating notes." });
          return { ok: false, blockedByQuota: true, status: 402, error: "Credits exhausted" };
        }
        if (!res.ok) {
          const msg = res.message || "Could not update note";
          setErrorState({ code: res.status || "ERROR", title: "Update Note Failed", message: msg });
          return { ok: false, error: msg, status: res.status };
        }
        saved = res.fromServer ? normalizeNote(res.data?.note || res.data) : res.data;
      } else if (store.isTrialMode || initialStore) {
        saved = buildLocalUpdated();
      }

      if (hasFolderUpdate && !store.isTrialMode && !initialStore) {
        const targetFolderId = updates.folderId ? String(updates.folderId) : null;
        if (String(saved?.folderId || "") !== String(targetFolderId || "")) {
          const moveRes = await syncWithServerOrLocal(
            `/api/notes/${noteId}/move`,
            { method: "PATCH", body: JSON.stringify({ folderId: targetFolderId }) },
            null,
            { allowFallback: false }
          );
          if (!moveRes.ok) {
            const msg = moveRes.message || "Could not move note to folder";
            setErrorState({ code: moveRes.status || "ERROR", title: "Move Note Failed", message: msg });
            return { ok: false, error: msg, status: moveRes.status };
          }
          if (moveRes.data) saved = normalizeNote(moveRes.data);
        }
      }

      if (saved) {
        recordNoteMutation("upsert", saved);
        setStore((prev) => ({
          ...prev,
          notes: (prev.notes || []).map((n) => (n.id === noteId ? saved : n)),
        }));
      }
      return { ok: true, id: saved?.id, note: saved };
    },
    [store.notes, store.isTrialMode, initialStore, resolveCourse, recordNoteMutation]
  );

  const togglePinNote = useCallback(
    async (noteId) => {
      const target = store.notes.find((n) => n.id === noteId);
      if (!target) return null;
      const nextPinned = !target.isPinned;
      const nowIso = new Date().toISOString();

      const res = await syncWithServerOrLocal(
        `/api/notes/${noteId}/pin`,
        { method: "PATCH", body: JSON.stringify({ isPinned: nextPinned }) },
        () => normalizeNote({ ...target, isPinned: nextPinned, updatedAtIso: nowIso, lastAccessedAt: nowIso }),
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );
      if (!res.ok) {
        setErrorState({
          code: res.status || "ERROR",
          title: "Pin Note Failed",
          message: res.message || "Could not update pin state.",
        });
        return null;
      }
      const updated = res.fromServer
        ? normalizeNote(res.data)
        : normalizeNote({ ...target, isPinned: nextPinned, updatedAtIso: nowIso, lastAccessedAt: nowIso });
      if (updated) recordNoteMutation("upsert", updated);
      setStore((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => (n.id === noteId ? updated : n)),
      }));
      return updated;
    },
    [store.notes, store.isTrialMode, initialStore, recordNoteMutation]
  );

  const deleteNote = useCallback(
    async (noteId) => {
      const res = await syncWithServerOrLocal(
        `/api/notes/${noteId}`,
        { method: "DELETE" },
        () => ({}),
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );
      if (!res.ok) {
        setErrorState({
          code: res.status || "ERROR",
          title: "Delete Note Failed",
          message: res.message || "Could not delete note.",
        });
        return false;
      }
      recordNoteMutation("delete", noteId);
      setStore((prev) => ({
        ...prev,
        notes: prev.notes.filter((n) => n.id !== noteId),
      }));
      return true;
    },
    [store.isTrialMode, initialStore, recordNoteMutation]
  );

  const generateNoteMindMap = useCallback(
    async (noteId) => {
      const existing = (store.notes || []).find((n) => n.id === noteId);
      const res = await syncWithServerOrLocal(
        `/api/notes/${noteId}/mindmap`,
        { method: "POST" },
        () => {
          if (!existing) return null;
          const nowIso = new Date().toISOString();
          return normalizeNote({
            ...existing,
            mindMap: buildFallbackMindMap(existing),
            updatedAtIso: nowIso,
            lastAccessedAt: nowIso,
          });
        },
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );
      if (res.quotaExceeded) {
        setPaywallState({ open: true, reason: "Credits exhausted for Mind Map generation." });
        return null;
      }
      if (!res.ok) {
        setErrorState({
          code: res.status || "ERROR",
          title: "Mind Map Generation Failed",
          message: res.message || "Could not generate concept mind map.",
        });
        return null;
      }
      const updated = res.fromServer ? normalizeNote(res.data) : normalizeNote(res.data);
      if (updated) {
        recordNoteMutation("upsert", updated);
        setStore((prev) => ({
          ...prev,
          notes: prev.notes.map((n) => (n.id === noteId ? updated : n)),
        }));
      }
      return updated;
    },
    [store.notes, store.isTrialMode, initialStore, recordNoteMutation]
  );

  const createFolder = useCallback(
    async ({ name, color = "#7c3aed", parentId = null }) => {
      const clean = String(name || "").trim();
      if (!clean) return null;
      const targetParent = parentId ? String(parentId) : null;
      if (store.isTrialMode || initialStore) {
        const dup = (store.folders || []).some(
          (f) =>
            String(f.name || "").trim().toLowerCase() === clean.toLowerCase() &&
            String(f.parentId || "") === String(targetParent || "")
        );
        if (dup) {
          const msg = "A folder with this name already exists here";
          setErrorState({ code: 409, title: "Create Folder Failed", message: msg });
          throw new Error(msg);
        }
      }

      const localFolder = { id: `folder-${Date.now()}`, name: clean, color, parentId: targetParent };
      const res = await syncWithServerOrLocal(
        "/api/folders",
        { method: "POST", body: JSON.stringify({ name: clean, color, parentId: targetParent }) },
        () => localFolder,
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );
      if (!res.ok) {
        const msg = res.message || "Could not create folder";
        setErrorState({ code: res.status || "ERROR", title: "Create Folder Failed", message: msg });
        throw new Error(msg);
      }
      const saved = res.fromServer ? normalizeFolder(res.data?.folder || res.data) : localFolder;
      if (!saved) {
        const msg = "Invalid folder payload received from server";
        setErrorState({ code: "ERROR", title: "Create Folder Failed", message: msg });
        throw new Error(msg);
      }
      recordFolderMutation("upsert", saved);
      setStore((prev) => ({ ...prev, folders: [...(prev.folders || []), saved] }));
      return saved;
    },
    [store.folders, store.isTrialMode, initialStore, recordFolderMutation]
  );

  const renameFolder = useCallback(
    async (folderId, patchOrName = {}) => {
      const patch = typeof patchOrName === "string" ? { name: patchOrName } : patchOrName || {};
      const cleanName = patch.name !== undefined ? String(patch.name || "").trim() : undefined;
      if (patch.name !== undefined && !cleanName) return null;

      const existing = (store.folders || []).find((f) => String(f.id) === String(folderId));
      if ((store.isTrialMode || initialStore) && cleanName && existing) {
        const dup = (store.folders || []).some(
          (f) =>
            String(f.id) !== String(folderId) &&
            String(f.name || "").trim().toLowerCase() === cleanName.toLowerCase() &&
            String(f.parentId || "") === String(existing.parentId || "")
        );
        if (dup) {
          const msg = "A folder with this name already exists here";
          setErrorState({ code: 409, title: "Update Folder Failed", message: msg });
          return null;
        }
      }

      const bodyPatch = {
        ...(cleanName !== undefined ? { name: cleanName } : {}),
        ...(patch.color !== undefined ? { color: patch.color } : {}),
        ...(patch.parentId !== undefined ? { parentId: patch.parentId } : {}),
      };

      const res = await syncWithServerOrLocal(
        `/api/folders/${folderId}`,
        { method: "PATCH", body: JSON.stringify(bodyPatch) },
        () => ({ ...(existing || { id: folderId }), ...bodyPatch }),
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );
      if (!res.ok) {
        setErrorState({
          code: res.status || "ERROR",
          title: "Update Folder Failed",
          message: res.message || "Could not update folder.",
        });
        return null;
      }
      const normalized = res.fromServer ? normalizeFolder(res.data?.folder || res.data) : null;
      if (normalized) recordFolderMutation("upsert", normalized);
      setStore((prev) => ({
        ...prev,
        folders: (prev.folders || []).map((f) => {
          if (String(f.id) !== String(folderId)) return f;
          return normalized
            ? { ...f, ...normalized, ...(typeof f.noteCount === "number" ? { noteCount: f.noteCount } : {}) }
            : { ...f, ...bodyPatch };
        }),
      }));
      return normalized || true;
    },
    [store.folders, store.isTrialMode, initialStore, recordFolderMutation]
  );

  const deleteFolder = useCallback(
    async (folderId) => {
      const res = await syncWithServerOrLocal(
        `/api/folders/${folderId}`,
        { method: "DELETE" },
        () => ({ deleted: true }),
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );
      if (!res.ok) {
        setErrorState({
          code: res.status || "ERROR",
          title: "Delete Folder Failed",
          message: res.message || "Could not delete folder.",
        });
        return false;
      }
      recordFolderMutation("delete", folderId);
      setStore((prev) => ({
        ...prev,
        folders: (prev.folders || [])
          .filter((f) => String(f.id) !== String(folderId))
          .map((f) => (String(f.parentId || "") === String(folderId) ? { ...f, parentId: null } : f)),
        notes: (prev.notes || []).map((n) =>
          String(n.folderId || "") === String(folderId) ? { ...n, folderId: null } : n
        ),
      }));
      return true;
    },
    [store.isTrialMode, initialStore, recordFolderMutation]
  );

  const moveNoteToFolder = useCallback(
    async (noteId, folderId) => {
      const targetFolderId = folderId ? String(folderId) : null;
      const existing = (store.notes || []).find((n) => n.id === noteId);
      if ((store.isTrialMode || initialStore) && targetFolderId) {
        const folderExists = (store.folders || []).some((f) => String(f.id) === targetFolderId);
        if (!folderExists) {
          setErrorState({ code: 404, title: "Move Note Failed", message: "Target folder not found" });
          return null;
        }
      }
      const nowIso = new Date().toISOString();
      const res = await syncWithServerOrLocal(
        `/api/notes/${noteId}/move`,
        { method: "PATCH", body: JSON.stringify({ folderId: targetFolderId }) },
        () =>
          existing
            ? normalizeNote({ ...existing, folderId: targetFolderId, updatedAtIso: nowIso, lastAccessedAt: nowIso })
            : { id: noteId, folderId: targetFolderId },
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );
      if (!res.ok) {
        setErrorState({
          code: res.status || "ERROR",
          title: "Move Note Failed",
          message: res.message || "Could not move note.",
        });
        return null;
      }
      const updated = res.fromServer && res.data ? normalizeNote(res.data) : res.data;
      if (updated && updated.id) recordNoteMutation("upsert", updated);
      setStore((prev) => ({
        ...prev,
        notes: (prev.notes || []).map((n) =>
          n.id === noteId
            ? updated && updated.id
              ? updated
              : { ...n, folderId: targetFolderId, updatedAtIso: nowIso, lastAccessedAt: nowIso }
            : n
        ),
      }));
      return updated || true;
    },
    [store.notes, store.folders, store.isTrialMode, initialStore, recordNoteMutation]
  );

  const renameNote = useCallback(
    async (noteId, title) => {
      const clean = String(title || "").trim();
      if (!clean) return null;
      const existing = (store.notes || []).find((n) => n.id === noteId);
      const nowIso = new Date().toISOString();
      const buildLocalRenamed = () => {
        if (!existing) return { id: noteId, title: clean };
        const nextVersions = [...(existing.versions || [])];
        if (existing.title !== clean) {
          nextVersions.push(buildLocalNoteVersionSnapshot(existing, "manual_edit"));
        }
        return normalizeNote({
          ...existing,
          title: clean,
          versions: nextVersions.slice(-20),
          updatedAt: "Just now",
          updatedAtIso: nowIso,
          lastAccessedAt: nowIso,
        });
      };

      const res = await syncWithServerOrLocal(
        `/api/notes/${noteId}/rename`,
        { method: "PATCH", body: JSON.stringify({ title: clean }) },
        buildLocalRenamed,
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );
      if (!res.ok) {
        setErrorState({
          code: res.status || "ERROR",
          title: "Rename Note Failed",
          message: res.message || "Could not rename note.",
        });
        return null;
      }
      const updated = res.fromServer && res.data ? normalizeNote(res.data) : res.data;
      if (updated && updated.id) recordNoteMutation("upsert", updated);
      setStore((prev) => ({
        ...prev,
        notes: (prev.notes || []).map((n) =>
          n.id === noteId ? (updated && updated.id ? updated : { ...n, title: clean }) : n
        ),
      }));
      return updated || true;
    },
    [store.notes, store.isTrialMode, initialStore, recordNoteMutation]
  );

  const shareNoteLink = useCallback(
    async (noteId) => {
      const existing = (store.notes || []).find((n) => n.id === noteId);
      const fallbackToken = existing?.shareToken || `sh-${Date.now().toString(36)}`;
      const res = await syncWithServerOrLocal(
        `/api/notes/${noteId}/share`,
        { method: "POST" },
        () => ({
          noteId,
          shareToken: fallbackToken,
          sharePath: `/shared/notes/${fallbackToken}`,
        }),
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );
      if (!res.ok) {
        setErrorState({
          code: res.status || "ERROR",
          title: "Share Note Failed",
          message: res.message || "Could not generate share link.",
        });
        return null;
      }
      const shareToken = res.data?.shareToken;
      if (!shareToken) {
        setErrorState({
          code: "ERROR",
          title: "Share Note Failed",
          message: "Server did not return a share token.",
        });
        return null;
      }
      const sharePath = res.data?.sharePath || `/shared/notes/${shareToken}`;
      if (existing) recordNoteMutation("upsert", { ...existing, shareToken });
      setStore((prev) => ({
        ...prev,
        notes: (prev.notes || []).map((n) => (n.id === noteId ? { ...n, shareToken } : n)),
      }));
      return { noteId: res.data?.noteId || noteId, shareToken, sharePath };
    },
    [store.notes, store.isTrialMode, initialStore, recordNoteMutation]
  );

  const fetchSharedNote = useCallback(
    async (token) => {
      const cleanToken = String(token || "").trim();
      if (!cleanToken) {
        return { ok: false, error: "Invalid share link", status: 400 };
      }

      if (store.isTrialMode || initialStore) {
        const localMatch = (store.notes || []).find((n) => n.shareToken === cleanToken);
        if (localMatch) {
          return { ok: true, note: localMatch };
        }
        if (cleanToken.startsWith("sh-")) {
          return { ok: false, error: "Shared note not found", status: 404 };
        }
      }

      const res = await syncWithServerOrLocal(
        `/api/notes/shared/${encodeURIComponent(cleanToken)}`,
        { method: "GET" },
        null,
        { allowFallback: false }
      );
      if (!res.ok || !res.data) {
        return {
          ok: false,
          error: res.message || "Shared note not found",
          status: res.status || 404,
        };
      }
      const note = normalizeNote(res.data?.note || res.data);
      if (!note) {
        return { ok: false, error: "Shared note not found", status: 404 };
      }
      return { ok: true, note };
    },
    [store.notes, store.isTrialMode, initialStore]
  );

  const openDailyNote = useCallback(
    async (dateStr = null) => {
      const today = dateStr || new Date().toISOString().slice(0, 10);
      const existing = (store.notes || []).find((n) => n.isDailyNote && n.dailyDate === today);
      if (existing) return existing;
      const nowIso = new Date().toISOString();
      const targetCourse = activeCourse === "All Courses" ? "Daily Notes" : activeCourse;
      const localDaily = normalizeNote({
        id: `daily-${today}`,
        title: `Daily Study Note — ${today}`,
        course: targetCourse,
        sourceType: "Daily",
        isDailyNote: true,
        dailyDate: today,
        createdAt: nowIso,
        updatedAtIso: nowIso,
        lastAccessedAt: nowIso,
        updatedAt: "Just now",
        summary: "Today's focus goals, lecture highlights, and key recall questions.",
        cues: ["What is the #1 concept to master today?"],
        sections: [{ heading: "Today's Study Log", body: "Capture formulas, questions, and takeaways here.", highlight: "Daily review" }],
        keyTakeaway: "Review today's notes before sleep for stronger consolidation.",
        versions: [],
      });
      const res = await syncWithServerOrLocal(
        "/api/notes/daily",
        {
          method: "POST",
          body: JSON.stringify({
            date: today,
            ...(activeCourse && activeCourse !== "All Courses" ? { course: activeCourse } : {}),
          }),
        },
        () => localDaily,
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );
      if (!res.ok) {
        setErrorState({
          code: res.status || "ERROR",
          title: "Daily Note Failed",
          message: res.message || "Could not open daily note.",
        });
        return null;
      }
      const saved = res.fromServer ? normalizeNote(res.data?.note || res.data) : localDaily;
      if (saved) {
        recordNoteMutation("upsert", saved);
        setStore((prev) => ({
          ...prev,
          notes: [saved, ...(prev.notes || []).filter((n) => n.id !== saved.id)],
        }));
      }
      return saved;
    },
    [store.notes, activeCourse, store.isTrialMode, initialStore, recordNoteMutation]
  );

  const fetchNoteVersions = useCallback(
    async (noteId) => {
      const existing = (store.notes || []).find((n) => n.id === noteId);
      const buildTrialVersions = () => {
        const list = (existing?.versions || []).map((v, idx) => ({
          versionId: v?.versionId ? String(v.versionId) : String(v?.id || `v-${idx}`),
          title: v?.title || "",
          summary: v?.summary || "",
          content: typeof v?.content === "string" ? v.content : "",
          sections: Array.isArray(v?.sections) ? v.sections : [],
          keyTakeaway: v?.keyTakeaway || "",
          savedAt: v?.savedAt || null,
          reason: v?.reason || "manual_edit",
        }));
        return sortNoteVersionsNewestFirst(list);
      };

      const res = await syncWithServerOrLocal(
        `/api/notes/${noteId}/versions`,
        { method: "GET" },
        buildTrialVersions,
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );
      if (!res.ok) {
        setErrorState({
          code: res.status || "ERROR",
          title: "Version History Failed",
          message: res.message || "Could not load version history.",
        });
        return [];
      }
      const rawList = Array.isArray(res.data) ? res.data : res.data?.versions || [];
      const sorted = sortNoteVersionsNewestFirst(
        rawList.map((v, idx) => ({
          versionId: v?.versionId ? String(v.versionId) : String(v?.id || `v-${idx}`),
          title: v?.title || "",
          summary: v?.summary || "",
          content: typeof v?.content === "string" ? v.content : "",
          sections: Array.isArray(v?.sections) ? v.sections : [],
          keyTakeaway: v?.keyTakeaway || "",
          savedAt: v?.savedAt || null,
          reason: v?.reason || "manual_edit",
        }))
      );
      if (res.fromServer) {
        setStore((prev) => ({
          ...prev,
          notes: (prev.notes || []).map((n) =>
            n.id === noteId ? { ...n, versions: sorted } : n
          ),
        }));
      }
      return sorted;
    },
    [store.notes, store.isTrialMode, initialStore]
  );

  const restoreNoteVersion = useCallback(
    async (noteId, versionIdOrIndex) => {
      const existing = (store.notes || []).find((n) => n.id === noteId);
      const requestedRaw =
        versionIdOrIndex && typeof versionIdOrIndex === "object"
          ? versionIdOrIndex.versionId || versionIdOrIndex.id
          : versionIdOrIndex;
      const requestedStr = requestedRaw !== undefined && requestedRaw !== null ? String(requestedRaw) : "";
      const isNumericIdx = /^\d+$/.test(requestedStr);
      const sortedExisting = sortNoteVersionsNewestFirst(existing?.versions || []);

      const resolveLocalTarget = (versionsList) => {
        if (!Array.isArray(versionsList) || versionsList.length === 0) return null;
        const byId = versionsList.find(
          (v, idx) => String(v?.versionId || v?.id || `v-${idx}`) === requestedStr
        );
        if (byId) return byId;
        if (isNumericIdx) {
          const idx = Number(requestedStr);
          return versionsList[idx] || existing?.versions?.[idx] || null;
        }
        return null;
      };

      let target = resolveLocalTarget(sortedExisting);
      let resolvedVersionId = target?.versionId && !/^v-\d+$/.test(target.versionId)
        ? target.versionId
        : !isNumericIdx && requestedStr.length >= 4
        ? requestedStr
        : "";

      if (!store.isTrialMode && !initialStore && !resolvedVersionId && isNumericIdx) {
        const fetchedRes = await syncWithServerOrLocal(
          `/api/notes/${noteId}/versions`,
          { method: "GET" },
          null,
          { allowFallback: false }
        );
        if (fetchedRes.ok) {
          const list = sortNoteVersionsNewestFirst(
            Array.isArray(fetchedRes.data) ? fetchedRes.data : fetchedRes.data?.versions || []
          );
          target = list[Number(requestedStr)] || null;
          resolvedVersionId = target?.versionId ? String(target.versionId) : "";
        }
      }

      if (!store.isTrialMode && !initialStore && !resolvedVersionId) {
        setErrorState({
          code: 400,
          title: "Restore Version Failed",
          message: "Could not resolve version snapshot ID.",
        });
        return null;
      }

      const buildTrialRestored = () => {
        if (!existing || !target) return existing || null;
        const nowIso = new Date().toISOString();
        const backupSnapshot = buildLocalNoteVersionSnapshot(existing, "restore_backup");
        const nextVersions = [...(existing.versions || []), backupSnapshot].slice(-20);
        return normalizeNote({
          ...existing,
          title: target.title || existing.title,
          summary: target.summary ?? existing.summary,
          content: typeof target.content === "string" ? target.content : existing.content,
          sections: Array.isArray(target.sections) ? target.sections : existing.sections,
          keyTakeaway: target.keyTakeaway ?? existing.keyTakeaway,
          versions: nextVersions,
          updatedAt: "Just now",
          updatedAtIso: nowIso,
          lastAccessedAt: nowIso,
        });
      };

      const apiVersionId = resolvedVersionId || requestedStr;
      const res = await syncWithServerOrLocal(
        `/api/notes/${noteId}/versions/${encodeURIComponent(apiVersionId)}/restore`,
        { method: "POST" },
        buildTrialRestored,
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );
      if (!res.ok) {
        setErrorState({
          code: res.status || "ERROR",
          title: "Restore Version Failed",
          message: res.message || "Could not restore note version.",
        });
        return null;
      }
      const updated = res.fromServer ? normalizeNote(res.data?.note || res.data) : res.data;
      if (updated) {
        recordNoteMutation("upsert", updated);
        setStore((prev) => ({
          ...prev,
          notes: (prev.notes || []).map((n) => (n.id === noteId ? updated : n)),
        }));
      }
      return updated;
    },
    [store.notes, store.isTrialMode, initialStore, recordNoteMutation]
  );

  const generateSlideDeck = useCallback(
    async ({ title = "Study Presentation", sourceText = "", slideCount = 5, language = "en" } = {}) => {
      const cleanTitle = String(title || "").trim() || "Study Presentation";
      const cleanText = String(sourceText || "").trim();
      const count = Math.max(3, Math.min(12, Number(slideCount) || 5));

      const res = await syncWithServerOrLocal(
        "/api/ai/slide-deck",
        {
          method: "POST",
          body: JSON.stringify({
            title: cleanTitle,
            sourceText: cleanText,
            slideCount: count,
            language,
          }),
        },
        () => {
          const deck = buildLocalSlideDeck({ title: cleanTitle, sourceText: cleanText, slideCount: count, language });
          return { deck, html: buildPrintableSlideDeckHtml(deck) };
        },
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );

      if (res.quotaExceeded) {
        setPaywallState({ open: true, reason: "Credits exhausted for AI Slide Deck generation." });
        return { ok: false, blockedByQuota: true, status: 402, error: "Credits exhausted" };
      }

      if (!res.ok || !res.data?.deck) {
        const msg = res.message || "Could not generate slide deck.";
        setErrorState({ code: res.status || "ERROR", title: "Slide Deck Failed", message: msg });
        return { ok: false, error: msg, status: res.status };
      }

      const deck = res.data.deck;
      const html = res.data.html || buildPrintableSlideDeckHtml(deck);
      setLatestSlideDeck({ deck, html });
      return { ok: true, deck, html };
    },
    [store.isTrialMode, initialStore]
  );

  // --- Section 4: Flashcards & Image Occlusion ---
  const gradeFlashcard = useCallback(
    async (deckId, cardId, rating) => {
      setStore((prev) => applyCardGradeToStore(prev, deckId, cardId, rating));
      if (!store.isTrialMode && !initialStore) {
        const res = await syncWithServerOrLocal(
          `/api/flashcards/${deckId}/cards/${cardId}/review`,
          { method: "POST", body: JSON.stringify({ rating }) },
          null,
          { allowFallback: false }
        );
        if (res.ok && res.data?.deck) {
          const updatedDeck = normalizeDeck(res.data.deck);
          setStore((prev) => ({
            ...prev,
            decks: prev.decks.map((d) => (d.id === deckId ? updatedDeck : d)),
          }));
        }
      }
    },
    [store.isTrialMode, initialStore]
  );

  const createDeck = useCallback(
    async ({ title, course, cards }) => {
      const targetCourse = resolveCourse(course);
      const localDeck = {
        id: `deck-${Date.now()}`,
        title,
        course: targetCourse,
        dueCount: cards.length,
        retention: 100,
        cards: cards.map((c, idx) => ({
          id: `fc-new-${Date.now()}-${idx}`,
          front: c.front,
          back: c.back,
          clozeTemplate: c.clozeTemplate || "",
          topic: c.topic || "Custom",
          intervalDays: 0,
          easeFactor: 2.5,
          reps: 0,
          lapses: 0,
          dueNow: true,
        })),
      };

      const res = await syncWithServerOrLocal(
        "/api/flashcards",
        {
          method: "POST",
          body: JSON.stringify({ title, course: targetCourse, cards }),
        },
        () => localDeck,
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );

      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "Deck Save Failed", message: res.message });
        return null;
      }

      const saved = res.fromServer ? normalizeDeck(res.data) : localDeck;
      if (saved) recordDeckMutation("upsert", saved);
      setStore((prev) => ({ ...prev, decks: [saved, ...prev.decks] }));
      return saved;
    },
    [resolveCourse, store.isTrialMode, initialStore, recordDeckMutation]
  );

  const cloneCuratedPack = useCallback(
    async (pack = {}) => {
      if (!pack || !pack.title) {
        return { ok: false, error: "Catalog item is missing" };
      }
      if (pack.type === "Note Pack") {
        const payload = buildNotePayloadFromCatalogPack(pack);
        const created = await createManualNote(payload);
        return {
          ok: Boolean(created?.ok),
          kind: "note",
          note: created?.note || null,
          error: created?.error || null,
        };
      }
      const deck = await createDeck({
        title: pack.title,
        course: pack.subject || "General",
        cards: pack.cards || [],
      });
      return {
        ok: Boolean(deck),
        kind: "deck",
        deck: deck || null,
        error: deck ? null : "Could not clone question bank",
      };
    },
    [createManualNote, createDeck]
  );

  const deleteDeck = useCallback(
    async (deckId) => {
      const res = await syncWithServerOrLocal(
        `/api/flashcards/${deckId}`,
        { method: "DELETE" },
        () => ({}),
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) return false;
      setStore((prev) => ({
        ...prev,
        decks: prev.decks.filter((d) => d.id !== deckId),
      }));
      return true;
    },
    [store.isTrialMode, initialStore]
  );

  const generateAiFlashcardDeck = useCallback(
    async ({
      title = "",
      sourceType = "Topic",
      topic = "",
      rawText = "",
      sourceUrl = "",
      noteId = "",
      file = null,
      files = null,
      course = "All Courses",
      cardStyle = "mixed",
      count = 10,
    }) => {
      const targetCourse = resolveCourse(course);
      const safeCount = Math.max(3, Math.min(40, Number(count) || 10));
      const fileList = Array.isArray(files) && files.length > 0 ? files : file ? [file] : [];
      const firstFile = fileList[0] || null;
      const fileTitle = firstFile?.name
        ? firstFile.name.replace(/\.(pdf|png|jpe?g|webp|mp3|wav|m4a|mp4|webm|ogg|flac)$/i, "").trim()
        : "";
      const cleanTitle =
        title?.trim() ||
        fileTitle ||
        (topic?.trim() ? `${topic.trim().slice(0, 48)} Deck` : `${sourceType} Flashcards`);
      const cleanTopic = topic?.trim() || cleanTitle;

      const localDeck = normalizeDeck({
        id: `deck-${Date.now()}`,
        title: cleanTitle,
        course: targetCourse,
        sourceType,
        sourceLabel: firstFile?.name || sourceUrl || cleanTopic,
        cardStyle,
        dueCount: Math.min(safeCount, 4),
        retention: 100,
        cards: Array.from({ length: Math.min(safeCount, 4) }, (_, idx) => ({
          id: `fc-ai-${Date.now()}-${idx}`,
          front:
            cardStyle === "cloze"
              ? `Key principle #${idx + 1} of ${cleanTopic} involves [...].`
              : `Explain core concept #${idx + 1} of ${cleanTopic}.`,
          back: `Verified recall answer #${idx + 1} grounded in ${sourceType}: ${cleanTopic}.`,
          clozeTemplate:
            cardStyle === "cloze" || (cardStyle === "mixed" && idx % 2 === 1)
              ? `Key principle #${idx + 1} of ${cleanTopic} involves [[active recall]].`
              : "",
          hint: `Focus on how ${cleanTopic} behaves under exam conditions.`,
          starred: false,
          topic: cleanTopic,
          dueNow: true,
        })),
      });

      let requestOptions;
      if (fileList.length > 0 && (sourceType === "PDF" || sourceType === "Audio Rec" || sourceType === "Photo OCR")) {
        const fd = new FormData();
        if (sourceType === "Photo OCR") {
          fileList.forEach((f) => fd.append("files", f));
        } else {
          fd.append("file", fileList[0]);
        }
        fd.append("title", cleanTitle);
        fd.append("sourceType", sourceType);
        fd.append("course", targetCourse);
        fd.append("cardStyle", cardStyle);
        fd.append("count", String(safeCount));
        fd.append("asyncMode", "true");
        if (topic?.trim()) fd.append("topic", topic.trim());
        requestOptions = { method: "POST", body: fd };
      } else {
        requestOptions = {
          method: "POST",
          body: JSON.stringify({
            title: cleanTitle,
            sourceType,
            topic: cleanTopic,
            rawText: rawText?.trim() || "",
            sourceUrl: sourceUrl?.trim() || "",
            noteId: noteId || "",
            course: targetCourse,
            cardStyle,
            count: safeCount,
            asyncMode: true,
          }),
        };
      }

      const res = await syncWithServerOrLocal(
        "/api/flashcards/generate",
        requestOptions,
        () => localDeck,
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );

      if (res.quotaExceeded) {
        setPaywallState({ open: true, reason: "Credits exhausted for Flashcard generation." });
        return { blockedByQuota: true };
      }
      if (!res.ok) {
        setErrorState({
          code: res.status || "ERROR",
          title: "Flashcard Generation Failed",
          message: res.message || "Could not generate flashcards.",
        });
        return { error: res.message };
      }

      // Async 202 Accepted background job
      if (res.fromServer && res.data?.status === "queued" && res.data?.jobId) {
        try {
          sessionStorage.setItem(ACTIVE_FLASHCARD_JOB_STORAGE_KEY, res.data.jobId);
        } catch {
          // ignore
        }
        setFlashcardJob({
          jobId: res.data.jobId,
          title: res.data.title || cleanTitle,
          sourceType: res.data.sourceType || sourceType,
          course: res.data.course || targetCourse,
          stage: "queued",
          progress: 10,
          stageMeta: `Generating ${safeCount} flashcards from ${sourceType} in background...`,
        });
        return { queued: true, jobId: res.data.jobId, title: res.data.title || cleanTitle };
      }

      const saved = res.fromServer ? normalizeDeck(res.data) : localDeck;
      if (saved) recordDeckMutation("upsert", saved);
      setStore((prev) => ({
        ...prev,
        decks: [saved, ...prev.decks.filter((d) => d.id !== saved.id)],
      }));
      setSynthesisToast({
        id: `fc-done-${Date.now()}`,
        type: "completed",
        title: `Flashcards Ready: ${saved.title}`,
        message: `Generated ${saved.cards.length} FSRS flashcards from ${sourceType}.`,
        link: `/flashcards/${saved.id}/study`,
        ctaLabel: "Study Flashcards",
      });
      playNotificationSound("success");
      return { deck: saved, id: saved.id };
    },
    [resolveCourse, store.isTrialMode, initialStore, recordDeckMutation]
  );

  const addFlashcardToDeck = useCallback(
    async (deckId, card) => {
      const localCard = {
        id: `fc-card-${Date.now()}`,
        front: card.front,
        back: card.back,
        clozeTemplate: card.clozeTemplate || "",
        hint: card.hint || "",
        starred: Boolean(card.starred),
        topic: card.topic || "General",
        intervalDays: 0,
        easeFactor: 2.5,
        reps: 0,
        lapses: 0,
        dueNow: true,
      };
      const res = await syncWithServerOrLocal(
        `/api/flashcards/${deckId}/cards`,
        { method: "POST", body: JSON.stringify(card) },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "Add Card Failed", message: res.message });
        return null;
      }
      if (res.fromServer && res.data) {
        const updated = normalizeDeck(res.data.deck || res.data);
        setStore((prev) => ({
          ...prev,
          decks: prev.decks.map((d) => (d.id === deckId ? updated : d)),
        }));
        return updated;
      }
      setStore((prev) => ({
        ...prev,
        decks: prev.decks.map((d) => {
          if (d.id !== deckId) return d;
          const nextCards = [...d.cards, localCard];
          return { ...d, cards: nextCards, dueCount: nextCards.filter((c) => c.dueNow !== false).length };
        }),
      }));
      return localCard;
    },
    [store.isTrialMode, initialStore]
  );

  const updateFlashcardInDeck = useCallback(
    async (deckId, cardId, patch) => {
      setStore((prev) => ({
        ...prev,
        decks: prev.decks.map((d) =>
          d.id !== deckId
            ? d
            : {
                ...d,
                cards: d.cards.map((c) => (c.id === cardId ? { ...c, ...patch } : c)),
              }
        ),
      }));
      if (!store.isTrialMode && !initialStore) {
        const res = await syncWithServerOrLocal(
          `/api/flashcards/${deckId}/cards/${cardId}`,
          { method: "PATCH", body: JSON.stringify(patch) },
          null,
          { allowFallback: false }
        );
        if (res.ok && res.data) {
          const updated = normalizeDeck(res.data.deck || res.data);
          setStore((prev) => ({
            ...prev,
            decks: prev.decks.map((d) => (d.id === deckId ? updated : d)),
          }));
          return updated;
        }
      }
      return true;
    },
    [store.isTrialMode, initialStore]
  );

  const deleteFlashcardFromDeck = useCallback(
    async (deckId, cardId) => {
      const res = await syncWithServerOrLocal(
        `/api/flashcards/${deckId}/cards/${cardId}`,
        { method: "DELETE" },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) return false;
      if (res.fromServer && res.data) {
        const updated = normalizeDeck(res.data);
        setStore((prev) => ({
          ...prev,
          decks: prev.decks.map((d) => (d.id === deckId ? updated : d)),
        }));
        return true;
      }
      setStore((prev) => ({
        ...prev,
        decks: prev.decks.map((d) => {
          if (d.id !== deckId) return d;
          const nextCards = d.cards.filter((c) => c.id !== cardId);
          return { ...d, cards: nextCards, dueCount: nextCards.filter((c) => c.dueNow !== false).length };
        }),
      }));
      return true;
    },
    [store.isTrialMode, initialStore]
  );

  const importFlashcardsCsv = useCallback(
    async ({ title, course, csvText }) => {
      const targetCourse = resolveCourse(course);
      const parseLocalCsv = (raw) => {
        const lines = String(raw || "")
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        const parsed = [];
        lines.forEach((line, idx) => {
          const cols = line.split(",").map((s) => s.replace(/^"|"$/g, "").trim());
          if (idx === 0 && /^front$/i.test(cols[0]) && /^back$/i.test(cols[1] || "")) return;
          if (cols[0] && cols[1]) {
            parsed.push({
              id: `fc-csv-${Date.now()}-${idx}`,
              front: cols[0],
              back: cols[1],
              topic: cols[2] || "Imported",
              hint: cols[3] || "",
              starred: false,
              dueNow: true,
            });
          }
        });
        return parsed;
      };

      const localCards = parseLocalCsv(csvText);
      const localDeck = normalizeDeck({
        id: `deck-csv-${Date.now()}`,
        title: title?.trim() || "Imported CSV Deck",
        course: targetCourse,
        sourceType: "CSV Import",
        cards: localCards,
      });

      const res = await syncWithServerOrLocal(
        "/api/flashcards/import-csv",
        {
          method: "POST",
          body: JSON.stringify({ title: title?.trim() || "Imported CSV Deck", course: targetCourse, csvText }),
        },
        () => localDeck,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );

      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "CSV Import Failed", message: res.message });
        return null;
      }
      const saved = res.fromServer ? normalizeDeck(res.data) : localDeck;
      if (saved) recordDeckMutation("upsert", saved);
      setStore((prev) => ({ ...prev, decks: [saved, ...prev.decks] }));
      return saved;
    },
    [resolveCourse, store.isTrialMode, initialStore, recordDeckMutation]
  );

  const bulkUpdateFlashcards = useCallback(
    async (deckId, { cardIds = [], action, tag = "" }) => {
      if (!deckId || !Array.isArray(cardIds) || cardIds.length === 0) return null;
      const idSet = new Set(cardIds.map(String));
      const applyLocal = (deck) => {
        if (!deck || deck.id !== deckId) return deck;
        let nextCards = deck.cards || [];
        if (action === "delete") {
          nextCards = nextCards.filter((c) => !idSet.has(String(c.id)));
        } else {
          nextCards = nextCards.map((c) => {
            if (!idSet.has(String(c.id))) return c;
            if (action === "disable") return { ...c, disabled: true };
            if (action === "enable") return { ...c, disabled: false };
            if (action === "set_edit_later" || action === "mark_edit_later") return { ...c, editLater: true };
            if (action === "clear_edit_later") return { ...c, editLater: false };
            if (action === "add_tag" || action === "tag_add") {
              const clean = String(tag || "").trim();
              if (!clean) return c;
              const existing = Array.isArray(c.tags) ? c.tags : [];
              return { ...c, tags: existing.includes(clean) ? existing : [...existing, clean] };
            }
            if (action === "reset_progress") {
              return { ...c, intervalDays: 0, easeFactor: 2.5, reps: 0, lapses: 0, dueNow: true, lastRating: null };
            }
            return c;
          });
        }
        const dueCount = nextCards.filter((c) => !c.disabled && c.dueNow !== false).length;
        return { ...deck, cards: nextCards, dueCount };
      };

      const res = await syncWithServerOrLocal(
        `/api/flashcards/${deckId}/cards/bulk`,
        { method: "POST", body: JSON.stringify({ cardIds, action, tag }) },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) return null;
      if (res.fromServer && (res.data?.deck || res.data)) {
        const updated = normalizeDeck(res.data.deck || res.data);
        setStore((prev) => ({
          ...prev,
          decks: prev.decks.map((d) => (d.id === deckId ? updated : d)),
        }));
        return updated;
      }
      setStore((prev) => ({
        ...prev,
        decks: prev.decks.map(applyLocal),
      }));
      return true;
    },
    [store.isTrialMode, initialStore]
  );

  const importFormattedFlashcards = useCallback(
    async ({ title, course, format = "anki_tsv", content, termDelimiter = "\t", cardDelimiter = "\n" }) => {
      const targetCourse = resolveCourse(course);
      const parsed = format === "quizlet"
        ? parseQuizletText(content, { termDelimiter, cardDelimiter })
        : parseAnkiTsv(content);
      const localDeck = normalizeDeck({
        id: `deck-${format}-${Date.now()}`,
        title: title?.trim() || (format === "quizlet" ? "Imported Quizlet Deck" : "Imported Anki Deck"),
        course: targetCourse,
        sourceType: format === "quizlet" ? "Quizlet" : "Anki",
        cards: parsed.map((c, idx) => ({
          id: `fc-imp-${Date.now()}-${idx}`,
          ...c,
          dueNow: true,
        })),
      });

      const res = await syncWithServerOrLocal(
        "/api/flashcards/import",
        {
          method: "POST",
          body: JSON.stringify({
            title: localDeck.title,
            course: targetCourse,
            format,
            content,
            termDelimiter,
            cardDelimiter,
          }),
        },
        () => localDeck,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "Import Failed", message: res.message });
        return null;
      }
      const saved = res.fromServer ? normalizeDeck(res.data) : localDeck;
      if (saved) recordDeckMutation("upsert", saved);
      setStore((prev) => ({ ...prev, decks: [saved, ...prev.decks] }));
      return saved;
    },
    [resolveCourse, store.isTrialMode, initialStore, recordDeckMutation]
  );

  const addOcclusionMask = useCallback(
    async ({ occId = null, title = "Study Diagram", course = "All Courses", label, x, y, w = 22, h = 16 }) => {
      const targetCourse = resolveCourse(course);
      const path = occId ? `/api/flashcards/occlusion/${occId}/masks` : "/api/flashcards/occlusion";
      const res = await syncWithServerOrLocal(
        path,
        {
          method: "POST",
          body: JSON.stringify({ title, course: targetCourse, label, x, y, w, h }),
        },
        () => {
          const existing = store.occlusionDecks.find((o) => o.id === occId);
          return {
            id: occId || `occ-${Date.now()}`,
            title: existing?.title || title,
            course: existing?.course || targetCourse,
            imageUrl: existing?.imageUrl || "",
            masks: [...(existing?.masks || []), { id: `m-${Date.now()}`, label, x, y, w, h, revealed: false }],
          };
        },
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) return null;
      const saved = res.fromServer ? normalizeOcclusion(res.data) : res.data;
      setStore((prev) => {
        const exists = prev.occlusionDecks.some((o) => o.id === saved.id);
        return {
          ...prev,
          occlusionDecks: exists
            ? prev.occlusionDecks.map((o) => (o.id === saved.id ? saved : o))
            : [saved, ...prev.occlusionDecks],
        };
      });
      return saved;
    },
    [resolveCourse, store.occlusionDecks, store.isTrialMode, initialStore]
  );

  const saveOcclusionDiagram = useCallback(
    async ({ occId = null, title = "Study Diagram", course = "All Courses", imageUrl }) => {
      const targetCourse = resolveCourse(course);
      const res = await syncWithServerOrLocal(
        "/api/flashcards/occlusion/diagram",
        {
          method: "POST",
          body: JSON.stringify({ occId: occId || undefined, title, course: targetCourse, imageUrl }),
        },
        () => {
          const existing = store.occlusionDecks.find((o) => o.id === occId);
          return {
            id: occId || `occ-${Date.now()}`,
            title,
            course: targetCourse,
            imageUrl,
            masks: existing?.masks || [],
          };
        },
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) return null;
      const saved = res.fromServer ? normalizeOcclusion(res.data) : res.data;
      setStore((prev) => {
        const exists = prev.occlusionDecks.some((o) => o.id === saved.id);
        return {
          ...prev,
          occlusionDecks: exists
            ? prev.occlusionDecks.map((o) => (o.id === saved.id ? saved : o))
            : [saved, ...prev.occlusionDecks],
        };
      });
      return saved;
    },
    [resolveCourse, store.occlusionDecks, store.isTrialMode, initialStore]
  );

  const removeOcclusionMask = useCallback(
    async (occId, maskId) => {
      const res = await syncWithServerOrLocal(
        `/api/flashcards/occlusion/${occId}/masks/${maskId}`,
        { method: "DELETE" },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) return null;
      if (res.fromServer && res.data) {
        const saved = normalizeOcclusion(res.data);
        setStore((prev) => ({
          ...prev,
          occlusionDecks: prev.occlusionDecks.map((o) => (o.id === occId ? saved : o)),
        }));
        return saved;
      }
      let updatedLocal = null;
      setStore((prev) => ({
        ...prev,
        occlusionDecks: prev.occlusionDecks.map((o) => {
          if (o.id !== occId) return o;
          updatedLocal = { ...o, masks: o.masks.filter((m) => m.id !== maskId) };
          return updatedLocal;
        }),
      }));
      return updatedLocal;
    },
    [store.isTrialMode, initialStore]
  );

  // --- Section 3: Adaptive Quizzes ---
  const createQuizAndSubmit = useCallback(
    async (quizId, answers = {}, { timeSpentSec = 0, timedOut = false, mode = "full" } = {}) => {
      const quiz = store.quizzes.find((q) => q.id === quizId) || store.quizzes[0];
      if (!quiz) return null;

      const targetQuestions =
        mode === "missed_only" && quiz.lastAttempt?.missedQuestionIds?.length
          ? quiz.questions.filter((q) => quiz.lastAttempt.missedQuestionIds.includes(q.id))
          : quiz.questions;

      const localGraded = scoreQuizSubmission(
        targetQuestions.length ? targetQuestions : quiz.questions,
        answers,
        quiz.markingScheme
      );
      const localAttempt = {
        attemptId: `att-${Date.now()}`,
        attemptNumber: Number(quiz.attemptCount || 0) + 1,
        mode,
        ...localGraded,
        timeSpentSec: Math.max(0, Number(timeSpentSec || 0)),
        timedOut: Boolean(timedOut),
        aiAdvice: buildLocalQuizCoaching({
          graded: localGraded,
          markingScheme: quiz.markingScheme,
          timeSpentSec,
          timedOut,
        }),
        submittedAt: new Date().toISOString(),
      };

      const res = await syncWithServerOrLocal(
        `/api/quizzes/${quiz.id}/submit`,
        {
          method: "POST",
          body: JSON.stringify({
            answers,
            timeSpentSec: Math.max(0, Math.round(Number(timeSpentSec || 0))),
            timedOut: Boolean(timedOut),
            mode,
          }),
        },
        () => ({ diagnostics: localAttempt, quiz: null }),
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );

      if (!res.ok) {
        setErrorState({
          code: res.status || "ERROR",
          title: "Quiz Submission Failed",
          message: res.message || "Could not submit quiz attempt.",
        });
        return null;
      }

      const diagnostics = res.data?.diagnostics || (res.data?.percentage !== undefined ? res.data : localAttempt);
      const updatedServerQuiz = res.data?.quiz ? normalizeQuiz(res.data.quiz) : null;

      setLastQuizResult({ quizId: quiz.id, title: quiz.title, ...diagnostics });
      setStore((prev) => ({
        ...prev,
        xp: prev.xp + 40,
        quizzes: prev.quizzes.map((q) => {
          if (q.id !== quiz.id) return q;
          if (updatedServerQuiz) return updatedServerQuiz;
          const nextCount = Number(q.attemptCount || 0) + 1;
          const prevBest = typeof q.bestScore === "number" ? q.bestScore : -1;
          return {
            ...q,
            attemptStatus: "attempted",
            attemptCount: nextCount,
            lastScore: diagnostics.percentage,
            bestScore: Math.max(prevBest, diagnostics.percentage),
            lastAttempt: diagnostics,
            attempts: [diagnostics, ...(q.attempts || [])].slice(0, 20),
          };
        }),
      }));
      return diagnostics;
    },
    [store.quizzes, store.isTrialMode, initialStore]
  );

  const addCustomQuiz = useCallback(
    async ({
      title = "",
      sourceType = "Topic",
      topic = "",
      rawText = "",
      sourceUrl = "",
      noteId = "",
      file = null,
      course,
      questionCount = 5,
      difficulty = "Apply",
      timerMode = "total",
      durationMinutes = 10,
      secondsPerQuestion = 60,
      positiveMarks = 1,
      negativeMarkingEnabled = false,
      negativeMarks = 0,
    }) => {
      const targetCourse = resolveCourse(course);
      const safeCount = Math.max(1, Math.min(30, Number(questionCount) || 5));
      const cleanTitle =
        title?.trim() ||
        (file?.name ? file.name.replace(/\.[^/.]+$/, "").trim() : "") ||
        (topic?.trim() ? `${topic.trim().slice(0, 48)} Quiz` : `${sourceType} Practice Quiz`);
      const cleanTopic = topic?.trim() || cleanTitle;

      const templateQuestions = store.quizzes[0]?.questions || [];
      const fallbackQuestions =
        templateQuestions.length > 0
          ? Array.from({ length: Math.min(safeCount, templateQuestions.length) }, (_, i) => ({
              ...templateQuestions[i % templateQuestions.length],
              id: `q-${Date.now()}-${i}`,
              bloomLevel: difficulty,
            }))
          : [
              {
                id: `q-${Date.now()}-0`,
                topic: cleanTopic,
                bloomLevel: difficulty,
                prompt: `Which statement best summarizes the core principle of ${cleanTopic}?`,
                options: [
                  "Primary mechanism grounded in the source material",
                  "Unrelated secondary phenomenon",
                  "Inverse boundary condition",
                  "None of the above",
                ],
                correctOption: 0,
                explanation: `Grounded in ${sourceType}: ${cleanTopic}.`,
                citation: `${sourceType} source`,
              },
            ];

      const resolvedDuration =
        timerMode === "untimed"
          ? 0
          : timerMode === "per_question"
          ? Math.max(1, Math.ceil((safeCount * Number(secondsPerQuestion || 60)) / 60))
          : Math.max(1, Number(durationMinutes || Math.max(5, safeCount * 2)));

      const localQuiz = normalizeQuiz({
        id: `quiz-${Date.now()}`,
        title: cleanTitle,
        course: targetCourse,
        sourceType,
        sourceLabel: file?.name || sourceUrl || cleanTopic,
        sourceUrl: sourceType === "YouTube" ? sourceUrl : "",
        timerMode,
        durationMinutes: resolvedDuration,
        secondsPerQuestion: Number(secondsPerQuestion || 60),
        markingScheme: {
          positiveMarks: Number(positiveMarks || 1),
          negativeMarkingEnabled: Boolean(negativeMarkingEnabled),
          negativeMarks: negativeMarkingEnabled ? Number(negativeMarks || 0) : 0,
        },
        attemptStatus: "unattempted",
        attemptCount: 0,
        lastScore: null,
        bestScore: null,
        lastAttempt: null,
        attempts: [],
        questions: fallbackQuestions,
      });

      let requestOptions;
      if (file && (sourceType === "PDF" || sourceType === "Audio Rec")) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("title", cleanTitle);
        fd.append("sourceType", sourceType);
        fd.append("course", targetCourse);
        fd.append("bloomLevel", difficulty);
        fd.append("questionCount", String(safeCount));
        fd.append("timerMode", timerMode);
        fd.append("durationMinutes", String(resolvedDuration));
        fd.append("secondsPerQuestion", String(Number(secondsPerQuestion || 60)));
        fd.append("positiveMarks", String(Number(positiveMarks || 1)));
        fd.append("negativeMarkingEnabled", String(Boolean(negativeMarkingEnabled)));
        fd.append("negativeMarks", String(negativeMarkingEnabled ? Number(negativeMarks || 0) : 0));
        requestOptions = { method: "POST", body: fd };
      } else {
        requestOptions = {
          method: "POST",
          body: JSON.stringify({
            title: cleanTitle,
            sourceType,
            topic: cleanTopic,
            rawText: rawText?.trim() || "",
            sourceUrl: sourceUrl?.trim() || "",
            noteId: noteId || "",
            course: targetCourse,
            bloomLevel: difficulty,
            questionCount: safeCount,
            timerMode,
            durationMinutes: resolvedDuration,
            secondsPerQuestion: Number(secondsPerQuestion || 60),
            positiveMarks: Number(positiveMarks || 1),
            negativeMarkingEnabled: Boolean(negativeMarkingEnabled),
            negativeMarks: negativeMarkingEnabled ? Number(negativeMarks || 0) : 0,
          }),
        };
      }

      const res = await syncWithServerOrLocal(
        "/api/quizzes/generate",
        requestOptions,
        () => localQuiz,
        {
          allowFallback: store.isTrialMode || Boolean(initialStore),
          localOnly: store.isTrialMode || Boolean(initialStore),
        }
      );

      if (res.quotaExceeded) {
        setPaywallState({ open: true, reason: "Credits exhausted for Quiz generation." });
        return null;
      }
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "Quiz Generation Failed", message: res.message });
        return null;
      }

      const saved = res.fromServer ? normalizeQuiz(res.data) : localQuiz;
      if (saved) recordQuizMutation("upsert", saved);
      setStore((prev) => ({ ...prev, quizzes: [saved, ...prev.quizzes] }));
      return saved;
    },
    [store.quizzes, resolveCourse, store.isTrialMode, initialStore, recordQuizMutation]
  );

  const resetQuizAttempts = useCallback(
    async (quizId) => {
      const res = await syncWithServerOrLocal(
        `/api/quizzes/${quizId}/reset`,
        { method: "POST" },
        () => ({ id: quizId }),
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "Reset Failed", message: res.message });
        return false;
      }
      const updatedServerQuiz = res.fromServer && res.data ? normalizeQuiz(res.data) : null;
      setLastQuizResult((prev) => (prev?.quizId === quizId ? null : prev));
      setStore((prev) => ({
        ...prev,
        quizzes: prev.quizzes.map((q) => {
          if (q.id !== quizId) return q;
          if (updatedServerQuiz) return updatedServerQuiz;
          return {
            ...q,
            attemptStatus: "unattempted",
            attemptCount: 0,
            lastScore: null,
            bestScore: null,
            lastAttempt: null,
            attempts: [],
          };
        }),
      }));
      return true;
    },
    [store.isTrialMode, initialStore]
  );

  const deleteQuiz = useCallback(
    async (quizId) => {
      const res = await syncWithServerOrLocal(
        `/api/quizzes/${quizId}`,
        { method: "DELETE" },
        () => ({}),
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "Delete Failed", message: res.message });
        return false;
      }
      setLastQuizResult((prev) => (prev?.quizId === quizId ? null : prev));
      setStore((prev) => ({
        ...prev,
        quizzes: prev.quizzes.filter((q) => q.id !== quizId),
      }));
      return true;
    },
    [store.isTrialMode, initialStore]
  );

  const remediateQuizMissed = useCallback(
    async (quizId) => {
      if (store.isTrialMode || initialStore) return null;
      const res = await syncWithServerOrLocal(
        `/api/quizzes/${quizId}/remediate`,
        { method: "POST" },
        null,
        { allowFallback: false }
      );
      if (res.ok && res.data) {
        const deck = normalizeDeck(res.data);
        setStore((prev) => ({ ...prev, decks: [deck, ...prev.decks] }));
        return deck;
      }
      return null;
    },
    [store.isTrialMode, initialStore]
  );

  // --- Section 5 & 6: RAG Notebook & Audio Podcasts ---
  const uploadRagDocument = useCallback(
    async ({
      title = "",
      sourceType = "Paste",
      rawText = "",
      sourceUrl = "",
      noteId = "",
      file = null,
      files = null,
      course = "All Courses",
    }) => {
      const targetCourse = resolveCourse(course);
      const fileList = Array.isArray(files) && files.length > 0 ? files : file ? [file] : [];
      const firstFile = fileList[0] || null;
      const fileTitle = firstFile?.name
        ? firstFile.name.replace(/\.(pdf|png|jpe?g|webp|mp3|wav|m4a|mp4|webm|ogg|flac)$/i, "").trim()
        : "";
      const resolvedNote = noteId ? (store.notes || []).find((n) => n.id === noteId) : null;
      const cleanTitle =
        title.trim() ||
        fileTitle ||
        resolvedNote?.title ||
        (sourceUrl?.trim() ? `${sourceType} Study Source` : "Study Notebook");
      const resolvedSourceType =
        sourceType || (firstFile ? "PDF" : sourceUrl ? "YouTube" : noteId ? "Note" : "Paste");

      if (store.isTrialMode || initialStore) {
        const srcId = `src-${Date.now()}`;
        const excerpt =
          rawText.trim() ||
          resolvedNote?.summary ||
          (sourceUrl ? `Transcript excerpt from ${sourceUrl}` : "Indexed study material ready for strictly grounded Q&A.");
        const localDoc = normalizeRagDoc({
          id: `rag-${Date.now()}`,
          title: cleanTitle,
          course: targetCourse,
          summary: excerpt.slice(0, 180),
          starterQuestions: [
            `Summarize the key concepts in ${cleanTitle}`,
            `What are the most testable rules or definitions in ${cleanTitle}?`,
          ],
          pages: 1,
          vectors: 14,
          updatedAt: new Date().toISOString(),
          pageExcerpts: { 1: excerpt },
          sources: [
            {
              sourceId: srcId,
              title: firstFile?.name || cleanTitle,
              sourceType: resolvedSourceType,
              sourceLabel: firstFile?.name || sourceUrl || cleanTitle,
              pages: 1,
              chunkCount: 4,
              selected: true,
              summary: excerpt.slice(0, 120),
            },
          ],
          studioArtifacts: [],
          messages: [
            {
              id: `msg-${Date.now()}`,
              role: "assistant",
              text: `Indexed "${cleanTitle}" (${resolvedSourceType}). Strict Grounded-Only mode is active — ask any question to inspect exact citations [p. 1].`,
              citations: [1],
              citationDetails: [
                {
                  citationNum: 1,
                  pageNumber: 1,
                  sourceId: srcId,
                  sourceTitle: firstFile?.name || cleanTitle,
                  snippet: excerpt.slice(0, 220),
                },
              ],
              suggestedQuestions: [
                `What are the main takeaways from ${cleanTitle}?`,
                `List key definitions from ${cleanTitle}`,
              ],
              grounded: true,
            },
          ],
        });
        setStore((prev) => ({ ...prev, ragDocs: [localDoc, ...prev.ragDocs] }));
        return localDoc;
      }

      const isHeavySource = ["PDF", "YouTube", "Audio Rec", "Photo OCR"].includes(resolvedSourceType);
      let options;
      if (fileList.length > 0) {
        const fd = new FormData();
        if (resolvedSourceType === "Photo OCR") {
          fileList.forEach((f) => fd.append("files", f));
        } else {
          fd.append("file", fileList[0]);
        }
        fd.append("title", cleanTitle);
        fd.append("sourceType", resolvedSourceType);
        fd.append("course", targetCourse);
        fd.append("asyncMode", isHeavySource ? "true" : "false");
        if (rawText.trim()) fd.append("rawText", rawText.trim());
        options = { method: "POST", body: fd };
      } else {
        options = {
          method: "POST",
          body: JSON.stringify({
            title: cleanTitle,
            sourceType: resolvedSourceType,
            course: targetCourse,
            rawText: rawText.trim() || undefined,
            sourceUrl: sourceUrl?.trim() || undefined,
            noteId: noteId || undefined,
            asyncMode: isHeavySource,
          }),
        };
      }

      const res = await syncWithServerOrLocal("/api/rag/upload", options, null, { allowFallback: false });
      if (res.quotaExceeded) {
        setPaywallState({ open: true, reason: "Credits exhausted for RAG Notebook indexing." });
        return { blockedByQuota: true };
      }
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "RAG Upload Failed", message: res.message });
        return { error: res.message };
      }
      if (res.data?.status === "queued" && res.data?.jobId) {
        try {
          sessionStorage.setItem(ACTIVE_RAG_JOB_STORAGE_KEY, res.data.jobId);
        } catch {
          // ignore
        }
        setRagJob({
          jobId: res.data.jobId,
          title: res.data.title || cleanTitle,
          sourceType: res.data.sourceType || resolvedSourceType,
          course: res.data.course || targetCourse,
          stage: "queued",
          progress: 10,
          stageMeta: `Indexing ${resolvedSourceType} source in background...`,
        });
        return { queued: true, jobId: res.data.jobId, title: res.data.title || cleanTitle };
      }
      const saved = normalizeRagDoc(res.data);
      setStore((prev) => ({
        ...prev,
        quota: { ...prev.quota, ragDocsUsed: prev.ragDocs.length + 1 },
        ragDocs: [saved, ...prev.ragDocs.filter((d) => d.id !== saved.id)],
      }));
      return saved;
    },
    [resolveCourse, store.isTrialMode, store.notes, initialStore]
  );

  const addRagSource = useCallback(
    async (docId, { title = "", sourceType = "Paste", rawText = "", sourceUrl = "", noteId = "", file = null, files = null }) => {
      const fileList = Array.isArray(files) && files.length > 0 ? files : file ? [file] : [];
      const firstFile = fileList[0] || null;
      const resolvedNote = noteId ? (store.notes || []).find((n) => n.id === noteId) : null;
      const cleanTitle =
        title.trim() ||
        firstFile?.name ||
        resolvedNote?.title ||
        (sourceUrl?.trim() ? `${sourceType} Source` : `Additional ${sourceType}`);

      if (store.isTrialMode || initialStore) {
        const srcId = `src-${Date.now()}`;
        const excerpt =
          rawText.trim() ||
          resolvedNote?.summary ||
          (sourceUrl ? `Transcript from ${sourceUrl}` : `Indexed content for ${cleanTitle}.`);
        let updatedDoc = null;
        setStore((prev) => ({
          ...prev,
          ragDocs: prev.ragDocs.map((doc) => {
            if (doc.id !== docId) return doc;
            const existingPages = Object.keys(doc.pageExcerpts || {}).map(Number).filter(Boolean);
            const nextPage = (existingPages.length ? Math.max(...existingPages) : 0) + 1;
            const existingSources = Array.isArray(doc.sources) && doc.sources.length
              ? doc.sources
              : [
                  {
                    sourceId: "src-primary",
                    title: doc.title,
                    sourceType: "PDF",
                    pages: doc.pages || 1,
                    chunkCount: Math.max(1, existingPages.length),
                    selected: true,
                  },
                ];
            updatedDoc = {
              ...doc,
              pages: (doc.pages || 1) + 1,
              vectors: (doc.vectors || 0) + 8,
              pageExcerpts: { ...(doc.pageExcerpts || {}), [nextPage]: excerpt },
              sources: [
                ...existingSources,
                {
                  sourceId: srcId,
                  title: cleanTitle,
                  sourceType,
                  sourceLabel: firstFile?.name || sourceUrl || cleanTitle,
                  pages: 1,
                  chunkCount: 3,
                  selected: true,
                  summary: excerpt.slice(0, 120),
                },
              ],
            };
            return updatedDoc;
          }),
        }));
        return updatedDoc;
      }

      const isHeavySource = ["PDF", "YouTube", "Audio Rec", "Photo OCR"].includes(sourceType);
      let options;
      if (fileList.length > 0) {
        const fd = new FormData();
        if (sourceType === "Photo OCR") {
          fileList.forEach((f) => fd.append("files", f));
        } else {
          fd.append("file", fileList[0]);
        }
        fd.append("title", cleanTitle);
        fd.append("sourceType", sourceType);
        fd.append("asyncMode", isHeavySource ? "true" : "false");
        if (rawText.trim()) fd.append("rawText", rawText.trim());
        options = { method: "POST", body: fd };
      } else {
        options = {
          method: "POST",
          body: JSON.stringify({
            title: cleanTitle,
            sourceType,
            rawText: rawText.trim() || undefined,
            sourceUrl: sourceUrl?.trim() || undefined,
            noteId: noteId || undefined,
            asyncMode: isHeavySource,
          }),
        };
      }

      const res = await syncWithServerOrLocal(`/api/rag/${docId}/sources`, options, null, { allowFallback: false });
      if (res.quotaExceeded) {
        setPaywallState({ open: true, reason: "Credits exhausted for adding a notebook source." });
        return { blockedByQuota: true };
      }
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "Add Source Failed", message: res.message });
        return { error: res.message };
      }
      if (res.data?.status === "queued" && res.data?.jobId) {
        try {
          sessionStorage.setItem(ACTIVE_RAG_JOB_STORAGE_KEY, res.data.jobId);
        } catch {
          // ignore
        }
        setRagJob({
          jobId: res.data.jobId,
          title: res.data.title || cleanTitle,
          sourceType: res.data.sourceType || sourceType,
          stage: "queued",
          progress: 10,
          stageMeta: `Adding ${sourceType} source to notebook in background...`,
        });
        return { queued: true, jobId: res.data.jobId, title: res.data.title || cleanTitle };
      }
      const saved = normalizeRagDoc(res.data);
      setStore((prev) => ({
        ...prev,
        ragDocs: prev.ragDocs.map((d) => (d.id === docId ? saved : d)),
      }));
      return saved;
    },
    [store.isTrialMode, store.notes, initialStore]
  );

  const toggleRagSource = useCallback(
    async (docId, sourceId, selected) => {
      setStore((prev) => ({
        ...prev,
        ragDocs: prev.ragDocs.map((doc) => {
          if (doc.id !== docId) return doc;
          const baseSources =
            Array.isArray(doc.sources) && doc.sources.length > 0
              ? doc.sources
              : [
                  {
                    sourceId: "src-primary",
                    title: doc.title,
                    sourceType: "PDF",
                    pages: doc.pages || 1,
                    chunkCount: Math.max(1, Object.keys(doc.pageExcerpts || {}).length),
                    selected: true,
                  },
                ];
          const sources = baseSources.map((s) =>
            s.sourceId === sourceId ? { ...s, selected: Boolean(selected) } : s
          );
          return { ...doc, sources };
        }),
      }));
      if (!store.isTrialMode && !initialStore) {
        const res = await syncWithServerOrLocal(
          `/api/rag/${docId}/sources/${sourceId}`,
          { method: "PATCH", body: JSON.stringify({ selected: Boolean(selected) }) },
          null,
          { allowFallback: false }
        );
        if (res.ok && res.data) {
          const saved = normalizeRagDoc(res.data);
          setStore((prev) => ({
            ...prev,
            ragDocs: prev.ragDocs.map((d) => (d.id === docId ? saved : d)),
          }));
        }
      }
    },
    [store.isTrialMode, initialStore]
  );

  const removeRagSource = useCallback(
    async (docId, sourceId) => {
      if (store.isTrialMode || initialStore) {
        setStore((prev) => ({
          ...prev,
          ragDocs: prev.ragDocs.map((doc) => {
            if (doc.id !== docId) return doc;
            const nextSources = (doc.sources || []).filter((s) => s.sourceId !== sourceId);
            return { ...doc, sources: nextSources };
          }),
        }));
        return true;
      }
      const res = await syncWithServerOrLocal(
        `/api/rag/${docId}/sources/${sourceId}`,
        { method: "DELETE" },
        null,
        { allowFallback: false }
      );
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "Remove Source Failed", message: res.message });
        return false;
      }
      if (res.data) {
        const saved = normalizeRagDoc(res.data);
        setStore((prev) => ({
          ...prev,
          ragDocs: prev.ragDocs.map((d) => (d.id === docId ? saved : d)),
        }));
      }
      return true;
    },
    [store.isTrialMode, initialStore]
  );

  const renameRagDocument = useCallback(
    async (docId, { title, course } = {}) => {
      const cleanTitle = title?.trim();
      if (!cleanTitle) return null;
      setStore((prev) => ({
        ...prev,
        ragDocs: prev.ragDocs.map((d) =>
          d.id === docId ? { ...d, title: cleanTitle, ...(course ? { course } : {}) } : d
        ),
      }));
      if (!store.isTrialMode && !initialStore) {
        const res = await syncWithServerOrLocal(
          `/api/rag/${docId}`,
          { method: "PATCH", body: JSON.stringify({ title: cleanTitle, ...(course ? { course } : {}) }) },
          null,
          { allowFallback: false }
        );
        if (res.ok && res.data) {
          const saved = normalizeRagDoc(res.data);
          setStore((prev) => ({
            ...prev,
            ragDocs: prev.ragDocs.map((d) => (d.id === docId ? saved : d)),
          }));
          return saved;
        }
      }
      return true;
    },
    [store.isTrialMode, initialStore]
  );

  const deleteRagDocument = useCallback(
    async (docId) => {
      const res = await syncWithServerOrLocal(
        `/api/rag/${docId}`,
        { method: "DELETE" },
        () => ({}),
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "Delete Notebook Failed", message: res.message });
        return false;
      }
      setStore((prev) => ({
        ...prev,
        ragDocs: prev.ragDocs.filter((d) => d.id !== docId),
      }));
      return true;
    },
    [store.isTrialMode, initialStore]
  );

  const sendRagPrompt = useCallback(
    async (docId, prompt, { selectedSourceIds } = {}) => {
      const clean = prompt.trim();
      if (!clean) return null;
      if (Array.isArray(selectedSourceIds) && selectedSourceIds.length === 0) {
        return { error: "Select at least one source before asking a question." };
      }

      if (store.isTrialMode || initialStore) {
        setStore((prev) => ({
          ...prev,
          ragDocs: prev.ragDocs.map((doc) => {
            if (doc.id !== docId) return doc;
            const activeSources = (doc.sources || []).filter((s) =>
              Array.isArray(selectedSourceIds)
                ? selectedSourceIds.includes(s.sourceId)
                : s.selected !== false
            );
            const pages = Object.entries(doc.pageExcerpts || {});
            const firstPage = Number(pages[0]?.[0] || 1);
            const firstExcerpt = String(pages[0]?.[1] || "");
            const corpus = `${doc.title} ${activeSources.map((s) => `${s.title} ${s.summary || ""}`).join(" ")} ${pages.map(([, t]) => t).join(" ")}`.toLowerCase();
            const queryTokens = clean
              .toLowerCase()
              .replace(/[^a-z0-9\s]/g, " ")
              .split(/\s+/)
              .filter((t) => t.length >= 4 && !["what", "when", "where", "which", "about", "explain", "describe", "please", "from", "this", "that", "with", "your", "does", "have"].includes(t));
            const hasOverlap =
              queryTokens.length === 0 ||
              queryTokens.some((tok) => corpus.includes(tok));

            if (!hasOverlap && queryTokens.length > 0) {
              return {
                ...doc,
                messages: [
                  ...(doc.messages || []),
                  { id: `u-${Date.now()}`, role: "user", text: clean },
                  {
                    id: `a-${Date.now() + 1}`,
                    role: "assistant",
                    text: "Not found in your selected sources. Strict Grounded-Only mode only answers from checked notebook sources.",
                    citations: [],
                    citationDetails: [],
                    suggestedQuestions: [
                      `Summarize key concepts in ${doc.title}`,
                      `What evidence is shown on page ${firstPage}?`,
                    ],
                    grounded: false,
                  },
                ],
              };
            }

            return {
              ...doc,
              messages: [
                ...(doc.messages || []),
                { id: `u-${Date.now()}`, role: "user", text: clean },
                {
                  id: `a-${Date.now() + 1}`,
                  role: "assistant",
                  text: `Grounded answer for "${clean}": Verified against ${activeSources[0]?.title || doc.title} — see [p. ${firstPage}] for primary derivation and experimental conditions.`,
                  citations: [firstPage],
                  citationDetails: [
                    {
                      citationNum: 1,
                      pageNumber: firstPage,
                      sourceId: activeSources[0]?.sourceId || "src-primary",
                      sourceTitle: activeSources[0]?.title || doc.title,
                      snippet: firstExcerpt.slice(0, 240),
                    },
                  ],
                  suggestedQuestions: [
                    `Compare key mechanisms on page ${firstPage}`,
                    `Generate a quick exam question from ${activeSources[0]?.title || doc.title}`,
                  ],
                  grounded: true,
                },
              ],
            };
          }),
        }));
        return { ok: true };
      }

      const tempUserMsgId = `u-${Date.now()}`;
      setStore((prev) => ({
        ...prev,
        ragDocs: prev.ragDocs.map((doc) =>
          doc.id === docId
            ? { ...doc, messages: [...(doc.messages || []), { id: tempUserMsgId, role: "user", text: clean }] }
            : doc
        ),
      }));

      const res = await syncWithServerOrLocal(
        `/api/rag/${docId}/ask`,
        {
          method: "POST",
          body: JSON.stringify({
            query: clean,
            mode: "strict",
            ...(Array.isArray(selectedSourceIds) ? { selectedSourceIds } : {}),
          }),
        },
        null,
        { allowFallback: false }
      );

      if (res.quotaExceeded) {
        setPaywallState({ open: true, reason: "Credits exhausted for RAG query." });
        return { blockedByQuota: true };
      }
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "RAG Query Failed", message: res.message });
        return { error: res.message };
      }

      if (res.data?.document) {
        const updatedDoc = normalizeRagDoc(res.data.document);
        setStore((prev) => ({
          ...prev,
          ragDocs: prev.ragDocs.map((doc) => (doc.id === docId ? updatedDoc : doc)),
        }));
        return res.data;
      }

      const answerObj = typeof res.data?.answer === "object" ? res.data.answer : null;
      const answerText = answerObj?.text || res.data?.answer || res.data?.text || "Answer generated.";
      const citations = Array.isArray(answerObj?.citations)
        ? answerObj.citations
        : Array.isArray(res.data?.citations)
        ? res.data.citations
        : [];
      setStore((prev) => ({
        ...prev,
        ragDocs: prev.ragDocs.map((doc) =>
          doc.id === docId
            ? {
                ...doc,
                messages: [
                  ...(doc.messages || []),
                  {
                    id: answerObj?.id || `a-${Date.now()}`,
                    role: "assistant",
                    text: answerText,
                    citations,
                    citationDetails: Array.isArray(answerObj?.citationDetails) ? answerObj.citationDetails : [],
                    suggestedQuestions: Array.isArray(answerObj?.suggestedQuestions) ? answerObj.suggestedQuestions : [],
                    grounded: answerObj?.grounded !== false,
                    extractiveFallback: Boolean(answerObj?.extractiveFallback),
                  },
                ],
              }
            : doc
        ),
      }));
      return res.data;
    },
    [store.isTrialMode, initialStore]
  );

  const clearRagChat = useCallback(
    async (docId) => {
      if (store.isTrialMode || initialStore) {
        setStore((prev) => ({
          ...prev,
          ragDocs: prev.ragDocs.map((doc) => (doc.id === docId ? { ...doc, messages: [] } : doc)),
        }));
        return true;
      }
      const res = await syncWithServerOrLocal(
        `/api/rag/${docId}/messages`,
        { method: "DELETE" },
        null,
        { allowFallback: false }
      );
      if (!res.ok) return false;
      const saved = res.data ? normalizeRagDoc(res.data) : null;
      setStore((prev) => ({
        ...prev,
        ragDocs: prev.ragDocs.map((doc) =>
          doc.id === docId ? saved || { ...doc, messages: [] } : doc
        ),
      }));
      return true;
    },
    [store.isTrialMode, initialStore]
  );

  const pinRagMessageToNote = useCallback(
    async (docId, messageId) => {
      if (store.isTrialMode || initialStore) {
        const doc = store.ragDocs.find((d) => d.id === docId);
        const msg = doc?.messages?.find((m) => m.id === messageId);
        if (!doc || !msg) return null;
        const noteId = `note-pin-${Date.now()}`;
        const newNote = normalizeNote({
          id: noteId,
          title: `Pinned Insight: ${doc.title}`,
          course: doc.course,
          summary: msg.text.slice(0, 180),
          sections: [{ heading: "Grounded Insight", body: msg.text, highlight: doc.title }],
          keyTakeaway: msg.text.slice(0, 140),
        });
        setStore((prev) => ({
          ...prev,
          notes: [newNote, ...prev.notes],
          ragDocs: prev.ragDocs.map((d) =>
            d.id !== docId
              ? d
              : {
                  ...d,
                  messages: d.messages.map((m) =>
                    m.id === messageId ? { ...m, pinnedNoteId: noteId } : m
                  ),
                }
          ),
        }));
        return { note: newNote };
      }
      const res = await syncWithServerOrLocal(
        `/api/rag/${docId}/messages/${messageId}/pin`,
        { method: "POST" },
        null,
        { allowFallback: false }
      );
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "Pin Failed", message: res.message });
        return null;
      }
      const note = res.data?.note ? normalizeNote(res.data.note) : null;
      const updatedDoc = res.data?.document ? normalizeRagDoc(res.data.document) : null;
      setStore((prev) => ({
        ...prev,
        notes: note ? [note, ...prev.notes.filter((n) => n.id !== note.id)] : prev.notes,
        ragDocs: updatedDoc
          ? prev.ragDocs.map((d) => (d.id === docId ? updatedDoc : d))
          : prev.ragDocs,
      }));
      return res.data;
    },
    [store.ragDocs, store.isTrialMode, initialStore]
  );

  const generateRagStudioArtifact = useCallback(
    async (docId, { type = "study_guide", selectedSourceIds } = {}) => {
      if (store.isTrialMode || initialStore) {
        const doc = store.ragDocs.find((d) => d.id === docId);
        if (!doc) return null;
        const labels = {
          study_guide: "Study Guide",
          briefing: "Executive Briefing",
          faq: "Exam FAQ",
          timeline: "Concept Timeline",
          flashcards: "Flashcard Deck Draft",
          quiz: "Timed Quiz Draft",
        };
        const label = labels[type] || "Study Guide";
        const firstExcerpt = Object.values(doc.pageExcerpts || {})[0] || doc.title;
        const artifact = {
          id: `art-${Date.now()}`,
          type,
          title: `${label} — ${doc.title}`,
          content: `## ${label}\n\nGrounded strictly in **${doc.title}**:\n- ${firstExcerpt}\n- Review cited passages and test yourself before saving to Workspace.`,
          structuredData:
            type === "flashcards"
              ? {
                  cards: [
                    {
                      front: `Core concept from ${doc.title}?`,
                      back: firstExcerpt,
                      topic: doc.course,
                    },
                  ],
                }
              : type === "quiz"
              ? {
                  questions: [
                    {
                      prompt: `Which principle is directly stated in ${doc.title}?`,
                      options: [firstExcerpt.slice(0, 80), "Unrelated distractor", "Opposite claim", "None"],
                      correctOption: 0,
                      explanation: firstExcerpt,
                      topic: doc.course,
                    },
                  ],
                }
              : null,
          sourceIds: Array.isArray(selectedSourceIds) ? selectedSourceIds : [],
          savedEntityType: "",
          savedEntityId: "",
          createdAt: new Date().toISOString(),
        };
        setStore((prev) => ({
          ...prev,
          ragDocs: prev.ragDocs.map((d) =>
            d.id === docId
              ? { ...d, studioArtifacts: [artifact, ...(d.studioArtifacts || [])] }
              : d
          ),
        }));
        return { artifact };
      }

      const res = await syncWithServerOrLocal(
        `/api/rag/${docId}/studio`,
        {
          method: "POST",
          body: JSON.stringify({
            type,
            ...(Array.isArray(selectedSourceIds) ? { selectedSourceIds } : {}),
          }),
        },
        null,
        { allowFallback: false }
      );
      if (res.quotaExceeded) {
        setPaywallState({ open: true, reason: "Credits exhausted for Notebook Studio generation." });
        return { blockedByQuota: true };
      }
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "Studio Generation Failed", message: res.message });
        return { error: res.message };
      }
      const updatedDoc = res.data?.document ? normalizeRagDoc(res.data.document) : null;
      if (updatedDoc) {
        setStore((prev) => ({
          ...prev,
          ragDocs: prev.ragDocs.map((d) => (d.id === docId ? updatedDoc : d)),
        }));
      }
      return res.data;
    },
    [store.ragDocs, store.isTrialMode, initialStore]
  );

  const saveRagStudioArtifactToWorkspace = useCallback(
    async (docId, artifactId) => {
      if (store.isTrialMode || initialStore) {
        const doc = store.ragDocs.find((d) => d.id === docId);
        const artifact = doc?.studioArtifacts?.find((a) => a.id === artifactId);
        if (!doc || !artifact) return null;
        if (artifact.savedEntityId) {
          return {
            alreadySaved: true,
            savedEntityId: artifact.savedEntityId,
            savedEntityType: artifact.savedEntityType,
          };
        }
        let savedEntityType = "note";
        let savedEntityId = `note-studio-${Date.now()}`;
        if (artifact.type === "flashcards") {
          savedEntityType = "deck";
          savedEntityId = `deck-studio-${Date.now()}`;
          const deck = normalizeDeck({
            id: savedEntityId,
            title: artifact.title,
            course: doc.course,
            sourceType: "RAG Notebook",
            cards: artifact.structuredData?.cards || [
              { front: `Key concept from ${doc.title}`, back: artifact.content.slice(0, 160), topic: doc.course },
            ],
          });
          setStore((prev) => ({
            ...prev,
            decks: [deck, ...prev.decks],
            ragDocs: prev.ragDocs.map((d) =>
              d.id !== docId
                ? d
                : {
                    ...d,
                    studioArtifacts: (d.studioArtifacts || []).map((a) =>
                      a.id === artifactId ? { ...a, savedEntityType, savedEntityId } : a
                    ),
                  }
            ),
          }));
          return { alreadySaved: false, savedEntityType, savedEntityId, savedEntity: deck };
        }
        if (artifact.type === "quiz") {
          savedEntityType = "quiz";
          savedEntityId = `quiz-studio-${Date.now()}`;
          const quiz = normalizeQuiz({
            id: savedEntityId,
            title: artifact.title,
            course: doc.course,
            sourceType: "RAG Notebook",
            questions: artifact.structuredData?.questions || [],
          });
          setStore((prev) => ({
            ...prev,
            quizzes: [quiz, ...prev.quizzes],
            ragDocs: prev.ragDocs.map((d) =>
              d.id !== docId
                ? d
                : {
                    ...d,
                    studioArtifacts: (d.studioArtifacts || []).map((a) =>
                      a.id === artifactId ? { ...a, savedEntityType, savedEntityId } : a
                    ),
                  }
            ),
          }));
          return { alreadySaved: false, savedEntityType, savedEntityId, savedEntity: quiz };
        }
        const note = normalizeNote({
          id: savedEntityId,
          title: artifact.title,
          course: doc.course,
          summary: artifact.content.slice(0, 200),
          sections: [{ heading: artifact.title, body: artifact.content }],
        });
        setStore((prev) => ({
          ...prev,
          notes: [note, ...prev.notes],
          ragDocs: prev.ragDocs.map((d) =>
            d.id !== docId
              ? d
              : {
                  ...d,
                  studioArtifacts: (d.studioArtifacts || []).map((a) =>
                    a.id === artifactId ? { ...a, savedEntityType, savedEntityId } : a
                  ),
                }
          ),
        }));
        return { alreadySaved: false, savedEntityType, savedEntityId, savedEntity: note };
      }

      const res = await syncWithServerOrLocal(
        `/api/rag/${docId}/studio/${artifactId}/save`,
        { method: "POST" },
        null,
        { allowFallback: false }
      );
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "Save to Workspace Failed", message: res.message });
        return { error: res.message };
      }
      const updatedDoc = res.data?.document ? normalizeRagDoc(res.data.document) : null;
      const entityType = res.data?.savedEntityType;
      const entity = res.data?.savedEntity;
      setStore((prev) => ({
        ...prev,
        notes:
          entityType === "note" && entity
            ? [normalizeNote(entity), ...prev.notes.filter((n) => n.id !== String(entity._id || entity.id))]
            : prev.notes,
        decks:
          entityType === "deck" && entity
            ? [normalizeDeck(entity), ...prev.decks.filter((d) => d.id !== String(entity._id || entity.id))]
            : prev.decks,
        quizzes:
          entityType === "quiz" && entity
            ? [normalizeQuiz(entity), ...prev.quizzes.filter((q) => q.id !== String(entity._id || entity.id))]
            : prev.quizzes,
        ragDocs: updatedDoc
          ? prev.ragDocs.map((d) => (d.id === docId ? updatedDoc : d))
          : prev.ragDocs,
      }));
      return res.data;
    },
    [store.ragDocs, store.isTrialMode, initialStore]
  );

  const generatePodcastEpisode = useCallback(
    async ({ topic = "", docId = undefined, noteId = undefined, course = "All Courses" }) => {
      const targetCourse = resolveCourse(course);
      const res = await syncWithServerOrLocal(
        "/api/podcasts/generate",
        {
          method: "POST",
          body: JSON.stringify({
            ...(docId ? { docId } : {}),
            ...(noteId ? { noteId } : {}),
            topic: topic.trim() || "Study Overview",
            course: targetCourse,
          }),
        },
        () => ({
          id: `pod-${Date.now()}`,
          title: `${topic.trim() || "Study Topic"} (Dual Host)`,
          course: targetCourse,
          durationSec: 360,
          hosts: ["Dr. Maya", "Leo"],
          transcript: [
            { timeSec: 10, speaker: "Maya", line: `Let's unpack ${topic.trim() || "today's topic"} step by step.`, citationPage: 1 },
          ],
        }),
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (res.quotaExceeded) {
        setPaywallState({ open: true, reason: "Credits exhausted for Podcast generation." });
        return null;
      }
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "Podcast Generation Failed", message: res.message });
        return null;
      }
      const saved = res.fromServer ? normalizePodcast(res.data) : res.data;
      setStore((prev) => ({ ...prev, podcasts: [saved, ...prev.podcasts] }));
      return saved;
    },
    [resolveCourse, store.isTrialMode, initialStore]
  );

  const interruptPodcastHost = useCallback(
    async (podcastId, questionText) => {
      const clean = questionText.trim();
      if (!clean) return null;
      const res = await syncWithServerOrLocal(
        `/api/podcasts/${podcastId}/interrupt`,
        { method: "POST", body: JSON.stringify({ question: clean }) },
        () => ({
          reply: `Maya: Great question about "${clean}" — focus on the core mechanism and boundary conditions.`,
        }),
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (res.quotaExceeded) {
        setPaywallState({ open: true, reason: "Credits exhausted for Host Interrupt." });
        return null;
      }
      if (!res.ok) return null;
      return res.data?.reply || res.data?.answer || res.data?.text || String(res.data);
    },
    [store.isTrialMode, initialStore]
  );

  // --- Section 8, 9, 10: Timetable, Exam Plan, Analytics & DOI ---
  const addTimetableEvent = useCallback(
    async (ev) => {
      const targetCourse = resolveCourse(ev.course);
      const startDate = ev.startDate || resolveNextDateForWeekday(ev.day || "Mon");
      const time = ev.time || "16:00";
      const durationMin = Number(ev.durationMin || 45);
      const startMs = toUtcMs(startDate, time);
      const payload = {
        ...ev,
        course: targetCourse,
        startDate,
        time,
        durationMin,
        startIso: ev.startIso || new Date(startMs).toISOString(),
        endIso: ev.endIso || new Date(startMs + durationMin * 60000).toISOString(),
      };

      const isLocal = store.isTrialMode || Boolean(initialStore);
      if (isLocal && !ev.force && !ev.allDay) {
        const occs = expandTimetableClient(store.timetableEvents, {
          rangeStart: startDate,
          rangeEnd: startDate,
        });
        const conflicts = detectTimetableConflictsClient(
          { ...payload, startMs, endMs: startMs + durationMin * 60000 },
          occs
        );
        if (conflicts.length > 0) {
          return {
            conflict: true,
            conflicts,
            message: `Overlaps with ${conflicts[0].title} (${conflicts[0].time})`,
          };
        }
      }

      const res = await syncWithServerOrLocal(
        "/api/timetable",
        { method: "POST", body: JSON.stringify(payload) },
        () => normalizeTimetableEvent({ id: `tt-${Date.now()}`, ...payload }),
        { allowFallback: isLocal }
      );
      if (!res.ok) {
        if (res.status === 409) {
          return {
            conflict: true,
            conflicts: res.data?.conflicts || [],
            message: res.message || "Time slot conflict detected.",
          };
        }
        setErrorState({
          code: res.status || "ERROR",
          title: "Timetable Save Failed",
          message: res.message,
        });
        return null;
      }
      const saved = normalizeTimetableEvent(res.data);
      setStore((prev) => ({ ...prev, timetableEvents: [...prev.timetableEvents, saved] }));
      return saved;
    },
    [resolveCourse, store.isTrialMode, store.timetableEvents, initialStore]
  );

  const updateTimetableEvent = useCallback(
    async (eventId, patch, { scope = "all", instanceDate = "" } = {}) => {
      const isLocal = store.isTrialMode || Boolean(initialStore);
      const existing = store.timetableEvents.find((ev) => ev.id === eventId);
      if (!existing) return null;

      if (isLocal && !patch.force && !patch.allDay && (patch.time || patch.startDate || patch.durationMin)) {
        const candDate = patch.startDate || instanceDate || existing.startDate;
        const candTime = patch.time || existing.time;
        const candDur = Number(patch.durationMin || existing.durationMin || 45);
        const candStartMs = toUtcMs(candDate, candTime);
        const occs = expandTimetableClient(store.timetableEvents, {
          rangeStart: candDate,
          rangeEnd: candDate,
        });
        const conflicts = detectTimetableConflictsClient(
          { startDate: candDate, time: candTime, durationMin: candDur, startMs: candStartMs, endMs: candStartMs + candDur * 60000 },
          occs,
          { ignoreEventId: eventId }
        );
        if (conflicts.length > 0) {
          return {
            conflict: true,
            conflicts,
            message: `Overlaps with ${conflicts[0].title} (${conflicts[0].time})`,
          };
        }
      }

      const res = await syncWithServerOrLocal(
        `/api/timetable/${eventId}`,
        { method: "PATCH", body: JSON.stringify({ ...patch, scope, instanceDate }) },
        () => {
          if (scope === "this" && instanceDate && existing.recurrence?.freq && existing.recurrence.freq !== "none") {
            const overrideStart = patch.startDate || instanceDate;
            const overrideTime = patch.time || existing.time;
            const overrideDur = Number(patch.durationMin || existing.durationMin || 45);
            const sMs = toUtcMs(overrideStart, overrideTime);
            return normalizeTimetableEvent({
              ...existing,
              ...patch,
              id: `tt-${Date.now()}`,
              seriesId: eventId,
              originalDate: instanceDate,
              startDate: overrideStart,
              time: overrideTime,
              durationMin: overrideDur,
              startIso: new Date(sMs).toISOString(),
              endIso: new Date(sMs + overrideDur * 60000).toISOString(),
              recurrence: { freq: "none", interval: 1, daysOfWeek: [], endDate: "" },
            });
          }
          if (scope === "following" && instanceDate && existing.recurrence?.freq && existing.recurrence.freq !== "none") {
            const newStart = patch.startDate || instanceDate;
            const newTime = patch.time || existing.time;
            const newDur = Number(patch.durationMin || existing.durationMin || 45);
            const sMs = toUtcMs(newStart, newTime);
            return normalizeTimetableEvent({
              ...existing,
              ...patch,
              id: `tt-${Date.now()}`,
              startDate: newStart,
              time: newTime,
              durationMin: newDur,
              startIso: new Date(sMs).toISOString(),
              endIso: new Date(sMs + newDur * 60000).toISOString(),
            });
          }
          return normalizeTimetableEvent({ ...existing, ...patch });
        },
        { allowFallback: isLocal }
      );

      if (!res.ok) {
        if (res.status === 409) {
          return {
            conflict: true,
            conflicts: res.data?.conflicts || [],
            message: res.message || "Time slot conflict detected.",
          };
        }
        return null;
      }

      const updated = normalizeTimetableEvent(res.data);
      setStore((prev) => {
        if (scope === "this" && instanceDate && existing.recurrence?.freq && existing.recurrence.freq !== "none") {
          return {
            ...prev,
            timetableEvents: [
              ...prev.timetableEvents.map((ev) =>
                ev.id === eventId
                  ? {
                      ...ev,
                      excludedDates: Array.from(new Set([...(ev.excludedDates || []), instanceDate])),
                    }
                  : ev
              ),
              updated,
            ],
          };
        }
        if (scope === "following" && instanceDate && existing.recurrence?.freq && existing.recurrence.freq !== "none") {
          const prevEnd = addDaysYmd(instanceDate, -1);
          return {
            ...prev,
            timetableEvents: [
              ...prev.timetableEvents.map((ev) =>
                ev.id === eventId
                  ? { ...ev, recurrence: { ...ev.recurrence, endDate: prevEnd } }
                  : ev
              ),
              updated,
            ],
          };
        }
        return {
          ...prev,
          timetableEvents: prev.timetableEvents.map((ev) => (ev.id === eventId ? updated : ev)),
        };
      });
      return updated;
    },
    [store.isTrialMode, store.timetableEvents, initialStore]
  );

  useEffect(() => {
    updateTimetableEventRef.current = updateTimetableEvent;
  }, [updateTimetableEvent]);

  const deleteTimetableEvent = useCallback(
    async (eventId, { scope = "all", instanceDate = "" } = {}) => {
      const isLocal = store.isTrialMode || Boolean(initialStore);
      const qs =
        scope !== "all" || instanceDate
          ? `?scope=${encodeURIComponent(scope)}&instanceDate=${encodeURIComponent(instanceDate)}`
          : "";
      const res = await syncWithServerOrLocal(
        `/api/timetable/${eventId}${qs}`,
        { method: "DELETE" },
        () => ({}),
        { allowFallback: isLocal }
      );
      if (!res.ok) return false;
      setStore((prev) => {
        if (scope === "this" && instanceDate) {
          return {
            ...prev,
            timetableEvents: prev.timetableEvents.map((ev) =>
              ev.id === eventId
                ? {
                    ...ev,
                    excludedDates: Array.from(new Set([...(ev.excludedDates || []), instanceDate])),
                  }
                : ev
            ),
          };
        }
        if (scope === "following" && instanceDate) {
          const prevEnd = addDaysYmd(instanceDate, -1);
          return {
            ...prev,
            timetableEvents: prev.timetableEvents.map((ev) =>
              ev.id === eventId
                ? { ...ev, recurrence: { ...ev.recurrence, endDate: prevEnd } }
                : ev
            ),
          };
        }
        return {
          ...prev,
          timetableEvents: prev.timetableEvents.filter(
            (ev) => ev.id !== eventId && ev.seriesId !== eventId
          ),
        };
      });
      return true;
    },
    [store.isTrialMode, initialStore]
  );

  const startFocusForBlock = useCallback(
    async (ev) => {
      if (!ev) return;
      const dur = Math.max(5, Math.min(180, Number(ev.durationMin || 25)));
      setActiveFocusBlockId(ev.id);
      activeFocusBlockRef.current = ev.id;
      activeFocusDurationRef.current = dur;
      setTimerSeconds(dur * 60);
      setTimerRunning(true);
      await updateTimetableEvent(ev.id, { status: "in_progress" });
    },
    [updateTimetableEvent]
  );

  const fetchFreeSlots = useCallback(
    async ({ from, to, durationMin = 45, wakeStartMin = 420, wakeEndMin = 1380 } = {}) => {
      const startYmd = from || formatYmdLocal(new Date());
      const endYmd = to || addDaysYmd(startYmd, 6);
      const isLocal = store.isTrialMode || Boolean(initialStore);
      if (!isLocal) {
        try {
          const qs = new URLSearchParams({
            from: startYmd,
            to: endYmd,
            durationMin: String(durationMin),
            wakeStartMin: String(wakeStartMin),
            wakeEndMin: String(wakeEndMin),
          }).toString();
          const res = await apiFetch(`/api/timetable/free-slots?${qs}`);
          if (res?.data) return res.data;
        } catch {
          // Fall back to deterministic client computation
        }
      }
      const occs = expandTimetableClient(store.timetableEvents, {
        rangeStart: startYmd,
        rangeEnd: endYmd,
      });
      return findFreeSlotsClient(occs, {
        from: startYmd,
        to: endYmd,
        durationMin,
        wakeStartMin,
        wakeEndMin,
      });
    },
    [store.isTrialMode, store.timetableEvents, initialStore]
  );

  const previewAutoSchedule = useCallback(
    async (opts = {}) => {
      const startYmd = opts.from || formatYmdLocal(new Date());
      const endYmd = opts.to || addDaysYmd(startYmd, 6);
      const isLocal = store.isTrialMode || Boolean(initialStore);
      if (!isLocal) {
        try {
          const res = await apiFetch("/api/timetable/auto-schedule/preview", {
            method: "POST",
            body: JSON.stringify({ ...opts, from: startYmd, to: endYmd }),
          });
          if (res?.data) return res.data;
        } catch {
          // Fall back to deterministic client scheduler
        }
      }
      const occs = expandTimetableClient(store.timetableEvents, {
        rangeStart: startYmd,
        rangeEnd: endYmd,
      });
      return buildAutoScheduleClient({
        examTasks: store.examPlan?.tasks || [],
        decks: store.decks || [],
        quizzes: store.quizzes || [],
        existingOccurrences: occs,
        from: startYmd,
        to: endYmd,
        dailyCapMin: opts.dailyCapMin ?? 240,
        preferredWindow: opts.preferredWindow ?? "any",
        blockDurationMin: opts.blockDurationMin ?? 45,
      });
    },
    [store.isTrialMode, store.timetableEvents, store.examPlan, store.decks, store.quizzes, initialStore]
  );

  const commitAutoSchedule = useCallback(
    async (blocks = []) => {
      const isLocal = store.isTrialMode || Boolean(initialStore);
      const res = await syncWithServerOrLocal(
        "/api/timetable/auto-schedule/commit",
        { method: "POST", body: JSON.stringify({ blocks }) },
        () => ({
          created: blocks.map((b, idx) =>
            normalizeTimetableEvent({ ...b, id: `tt-auto-${Date.now()}-${idx}` })
          ),
          skipped: [],
        }),
        { allowFallback: isLocal }
      );
      if (!res.ok) return { created: [], skipped: blocks };
      const created = (res.data?.created || []).map(normalizeTimetableEvent);
      setStore((prev) => ({
        ...prev,
        timetableEvents: [...prev.timetableEvents, ...created],
      }));
      return { created, skipped: res.data?.skipped || [] };
    },
    [store.isTrialMode, initialStore]
  );

  const importTimetableIcs = useCallback(
    async (icsText, { force = false } = {}) => {
      const isLocal = store.isTrialMode || Boolean(initialStore);
      const res = await syncWithServerOrLocal(
        "/api/timetable/import.ics",
        { method: "POST", body: JSON.stringify({ icsText, force }) },
        () => {
          const rawParsed = parseIcsClient(icsText);
          const parsed = Array.isArray(rawParsed) ? rawParsed : rawParsed?.events || [];
          const warnings = Array.isArray(rawParsed?.warnings) ? rawParsed.warnings : [];
          const imported = [];
          const skippedConflicts = [];
          const occs = expandTimetableClient(store.timetableEvents, {
            rangeStart: formatYmdLocal(new Date()),
            rangeEnd: addDaysYmd(formatYmdLocal(new Date()), 60),
          });
          for (let i = 0; i < parsed.length; i += 1) {
            const p = parsed[i];
            const conflicts = force ? [] : detectTimetableConflictsClient(p, occs);
            if (conflicts.length > 0) {
              skippedConflicts.push({ title: p.title, startDate: p.startDate, time: p.time, conflicts });
            } else {
              imported.push(normalizeTimetableEvent({ ...p, id: `tt-ics-${Date.now()}-${i}` }));
            }
          }
          return {
            importedCount: imported.length,
            skippedConflicts,
            warnings,
            events: imported,
          };
        },
        { allowFallback: isLocal }
      );
      if (!res.ok) return { importedCount: 0, skippedConflicts: [], warnings: [res.message || "Import failed"], events: [] };
      const imported = (res.data?.events || []).map(normalizeTimetableEvent);
      if (imported.length > 0) {
        setStore((prev) => ({
          ...prev,
          timetableEvents: [...prev.timetableEvents, ...imported],
        }));
      }
      return {
        importedCount: res.data?.importedCount ?? imported.length,
        skippedConflicts: res.data?.skippedConflicts || [],
        warnings: res.data?.warnings || [],
        events: imported,
      };
    },
    [store.isTrialMode, store.timetableEvents, initialStore]
  );

  const fetchTimetableAnalytics = useCallback(async () => {
    const isLocal = store.isTrialMode || Boolean(initialStore);
    if (!isLocal) {
      try {
        const res = await apiFetch("/api/timetable/analytics");
        if (res?.data) return res.data;
      } catch {
        // Compute from local store
      }
    }
    const evs = store.timetableEvents || [];
    const totalBlocks = evs.length;
    const completedBlocks = evs.filter((e) => e.status === "completed").length;
    const missedBlocks = evs.filter((e) => e.status === "missed").length;
    const skippedBlocks = evs.filter((e) => e.status === "skipped").length;
    const completedHours = Number(
      (
        evs
          .filter((e) => e.status === "completed")
          .reduce((s, e) => s + Number(e.actualDurationMin || e.durationMin || 0), 0) / 60
      ).toFixed(1)
    );
    const plannedHours = Number(
      (evs.reduce((s, e) => s + Number(e.durationMin || 0), 0) / 60).toFixed(1)
    );
    const adherenceRate = totalBlocks > 0 ? Math.round((completedBlocks / totalBlocks) * 100) : 0;
    return {
      totalBlocks,
      completedBlocks,
      missedBlocks,
      skippedBlocks,
      completedHours,
      plannedHours,
      adherenceRate,
    };
  }, [store.isTrialMode, store.timetableEvents, initialStore]);

  const toggleExamTask = useCallback(
    async (taskId) => {
      setStore((prev) => ({
        ...prev,
        examPlan: {
          ...prev.examPlan,
          tasks: (prev.examPlan?.tasks || []).map((t) =>
            t.id === taskId ? { ...t, done: !t.done } : t
          ),
        },
      }));
      if (!store.isTrialMode && !initialStore) {
        const res = await syncWithServerOrLocal(
          `/api/exam-plan/tasks/${taskId}`,
          { method: "PATCH" },
          null,
          { allowFallback: false }
        );
        if (res.ok && res.data) {
          setStore((prev) => ({ ...prev, examPlan: normalizeExamPlan(res.data) }));
        }
      }
    },
    [store.isTrialMode, initialStore]
  );

  const addExamTask = useCallback(
    async (title, due = "Dec 14", weight = 2) => {
      if (!title?.trim()) return null;
      const res = await syncWithServerOrLocal(
        "/api/exam-plan/tasks",
        { method: "POST", body: JSON.stringify({ title: title.trim(), due, weight }) },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (res.ok && res.fromServer && res.data) {
        const normalized = normalizeExamPlan(res.data);
        setStore((prev) => ({ ...prev, examPlan: normalized }));
        return normalized;
      }
      if (store.isTrialMode || initialStore) {
        setStore((prev) => ({
          ...prev,
          examPlan: {
            ...prev.examPlan,
            tasks: [
              ...(prev.examPlan?.tasks || []),
              { id: `task-${Date.now()}`, title: title.trim(), due, weight, done: false },
            ],
          },
        }));
      }
      return null;
    },
    [store.isTrialMode, initialStore]
  );

  const generateAiExamPlan = useCallback(
    async ({ examName = "Upcoming Exam", course = "All Courses", daysRemaining = 7, hoursPerDay = 2, topics = [] }) => {
      const targetCourse = resolveCourse(course);
      const safeTopics = topics.length ? topics : ["Core Concepts", "Practice Problems", "Timed Review"];
      const res = await syncWithServerOrLocal(
        "/api/exam-plan/generate",
        {
          method: "POST",
          body: JSON.stringify({
            examName,
            course: targetCourse,
            daysRemaining: Number(daysRemaining) || 7,
            hoursPerDay: Number(hoursPerDay) || 2,
            topics: safeTopics,
          }),
        },
        () => ({
          ...store.examPlan,
          examName,
          course: targetCourse,
          daysRemaining: Number(daysRemaining) || 7,
          generatedDays: generateExamDayPlan(safeTopics, daysRemaining, hoursPerDay),
        }),
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (res.quotaExceeded) {
        setPaywallState({ open: true, reason: "Credits exhausted for AI Exam Plan generation." });
        return null;
      }
      if (!res.ok) return null;
      const normalized = normalizeExamPlan(res.data);
      setStore((prev) => ({ ...prev, examPlan: normalized }));
      return normalized;
    },
    [resolveCourse, store.examPlan, store.isTrialMode, initialStore]
  );

  const searchAcademicDois = useCallback(
    async (q) => {
      if (store.isTrialMode || initialStore) return store.doiCatalog;
      const res = await syncWithServerOrLocal(
        `/api/analytics/doi?q=${encodeURIComponent(q || "")}`,
        { method: "GET" },
        () => [],
        { allowFallback: false }
      );
      if (res.ok && Array.isArray(res.data)) {
        const items = res.data.map(normalizeDoi).filter(Boolean);
        setStore((prev) => ({ ...prev, doiCatalog: items }));
        return items;
      }
      return [];
    },
    [store.isTrialMode, store.doiCatalog, initialStore]
  );

  const togglePinDoi = useCallback(
    async (doiOrItem) => {
      const doiStr = typeof doiOrItem === "string" ? doiOrItem : doiOrItem?.doi;
      const existing = store.doiCatalog.find((d) => d.doi === doiStr);
      const item = typeof doiOrItem === "object" ? doiOrItem : existing;
      if (!item?.doi) return;

      setStore((prev) => ({
        ...prev,
        doiCatalog: prev.doiCatalog.map((d) =>
          d.doi === item.doi ? { ...d, pinned: !d.pinned } : d
        ),
      }));

      if (!store.isTrialMode && !initialStore) {
        await syncWithServerOrLocal(
          "/api/analytics/doi/pin",
          {
            method: "POST",
            body: JSON.stringify({
              doi: item.doi,
              title: item.title,
              journal: item.journal,
              year: item.year,
              citationsCount: item.citationsCount,
            }),
          },
          null,
          { allowFallback: false }
        );
      }
    },
    [store.doiCatalog, store.isTrialMode, initialStore]
  );

  // --- Section 7: Collaborative Study Rooms & Live Quiz Battle ---
  const discoverStudyRooms = useCallback(
    async ({ search = "", course = "" } = {}) => {
      if (store.isTrialMode || initialStore) {
        return (store.studyRooms || []).map((r) => ({
          roomKey: r.id,
          name: r.name,
          course: r.course,
          description: r.description || "Collaborative study sprint",
          visibility: "public",
          isLocked: Boolean(r.isLocked),
          memberCount: r.peers?.length || 1,
          maxCapacity: r.maxCapacity || 25,
          isFull: (r.peers?.length || 1) >= (r.maxCapacity || 25),
          hostName: r.peers?.[0]?.name || "Host",
          isMember: true,
        }));
      }
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (course && course !== "All Courses") params.set("course", course);
      const res = await syncWithServerOrLocal(
        `/api/rooms/discover${params.toString() ? `?${params.toString()}` : ""}`,
        { method: "GET" },
        () => [],
        { allowFallback: false }
      );
      return res.ok && Array.isArray(res.data) ? res.data : [];
    },
    [store.isTrialMode, store.studyRooms, initialStore]
  );

  const previewRoomInvite = useCallback(
    async (inviteCode) => {
      const clean = String(inviteCode || "").trim().toUpperCase();
      if (!clean) return { error: "Invite code is required" };
      if (store.isTrialMode || initialStore) {
        const match = (store.studyRooms || []).find(
          (r) => String(r.inviteCode || "").toUpperCase() === clean
        );
        if (!match) return { error: "Invalid or expired invite code" };
        return {
          roomKey: match.id,
          inviteCode: match.inviteCode,
          name: match.name,
          course: match.course,
          description: match.description || "Collaborative study room",
          visibility: match.visibility || "private",
          isLocked: Boolean(match.isLocked),
          memberCount: match.peers?.length || 1,
          maxCapacity: match.maxCapacity || 25,
          isFull: false,
          isMember: true,
          hostName: match.peers?.[0]?.name || "Host",
        };
      }
      const res = await syncWithServerOrLocal(
        `/api/rooms/preview/${encodeURIComponent(clean)}`,
        { method: "GET" },
        null,
        { allowFallback: false }
      );
      if (!res.ok) return { error: res.message || "Invalid invite code", status: res.status };
      return res.data;
    },
    [store.isTrialMode, store.studyRooms, initialStore]
  );

  const createStudyRoom = useCallback(
    async ({ name, course = "All Courses", description = "", visibility = "private", maxCapacity = 25 }) => {
      const targetCourse = resolveCourse(course);
      const selfName = user?.name || "You";
      const selfId = String(user?.id || "p-self");
      const res = await syncWithServerOrLocal(
        "/api/rooms",
        {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            course: targetCourse,
            description: description.trim(),
            visibility,
            maxCapacity: Number(maxCapacity || 25),
          }),
        },
        () =>
          normalizeRoom(
            {
              roomKey: `room-${Date.now()}`,
              name: name.trim(),
              course: targetCourse,
              description: description.trim(),
              visibility,
              maxCapacity: Number(maxCapacity || 25),
              isLocked: false,
              hostId: selfId,
              inviteCode: `STQ-${String(Date.now()).slice(-6)}`,
              members: [
                {
                  userId: selfId,
                  name: selfName,
                  initials: selfName.slice(0, 2).toUpperCase(),
                  role: "host",
                  streak: store.streakDays,
                  status: "Focused",
                },
              ],
              goals: [],
              sharedAssets: [],
              messages: [
                {
                  id: `sys-${Date.now()}`,
                  sender: "System",
                  type: "system",
                  text: `Room "${name.trim()}" created.`,
                  timeLabel: "Just now",
                },
              ],
            },
            selfName
          ),
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) {
        setErrorState({ code: res.status || "400", title: "Create Room Failed", message: res.message });
        return null;
      }
      const saved = res.fromServer ? normalizeRoom(res.data, selfName) : res.data;
      setStore((prev) => ({ ...prev, studyRooms: [saved, ...prev.studyRooms.filter((r) => r.id !== saved.id)] }));
      return saved;
    },
    [resolveCourse, user?.id, user?.name, store.streakDays, store.isTrialMode, initialStore]
  );

  const joinStudyRoom = useCallback(
    async (inviteCode) => {
      const clean = String(inviteCode || "").trim().toUpperCase();
      if (store.isTrialMode || initialStore) {
        const match = (store.studyRooms || []).find(
          (r) => String(r.inviteCode || "").toUpperCase() === clean
        );
        if (match) return match;
        return { error: "Invalid invite code" };
      }
      const res = await syncWithServerOrLocal(
        "/api/rooms/join",
        { method: "POST", body: JSON.stringify({ inviteCode: clean }) },
        null,
        { allowFallback: false }
      );
      if (!res.ok) {
        setErrorState({ code: res.status || "404", title: "Room Join Failed", message: res.message });
        return { error: res.message || "Could not join room", status: res.status };
      }
      const saved = normalizeRoom(res.data, user?.name || "You");
      setStore((prev) => ({
        ...prev,
        studyRooms: [saved, ...prev.studyRooms.filter((r) => r.id !== saved.id)],
      }));
      return saved;
    },
    [user?.name, store.isTrialMode, store.studyRooms, initialStore]
  );

  const joinPublicStudyRoom = useCallback(
    async (roomKey) => {
      if (store.isTrialMode || initialStore) {
        return (store.studyRooms || []).find((r) => r.id === roomKey) || null;
      }
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomKey}/join-public`,
        { method: "POST" },
        null,
        { allowFallback: false }
      );
      if (!res.ok) {
        setErrorState({ code: res.status || "400", title: "Join Public Room Failed", message: res.message });
        return { error: res.message, status: res.status };
      }
      const saved = normalizeRoom(res.data, user?.name || "You");
      setStore((prev) => ({
        ...prev,
        studyRooms: [saved, ...prev.studyRooms.filter((r) => r.id !== saved.id)],
      }));
      return saved;
    },
    [user?.name, store.isTrialMode, store.studyRooms, initialStore]
  );

  const updateStudyRoom = useCallback(
    async (roomId, patch) => {
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}`,
        { method: "PATCH", body: JSON.stringify(patch) },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) {
        setErrorState({ code: res.status || "400", title: "Update Room Failed", message: res.message });
        return null;
      }
      if (res.fromServer && res.data) {
        const updated = normalizeRoom(res.data, user?.name || "You");
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) => (r.id === roomId ? updated : r)),
        }));
        return updated;
      }
      setStore((prev) => ({
        ...prev,
        studyRooms: prev.studyRooms.map((r) => (r.id === roomId ? { ...r, ...patch } : r)),
      }));
      return true;
    },
    [user?.name, store.isTrialMode, initialStore]
  );

  const regenerateRoomInvite = useCallback(
    async (roomId) => {
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/invite/regenerate`,
        { method: "POST" },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) return null;
      if (res.fromServer && res.data) {
        const updated = normalizeRoom(res.data, user?.name || "You");
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) => (r.id === roomId ? updated : r)),
        }));
        return updated;
      }
      const newCode = `STQ-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      setStore((prev) => ({
        ...prev,
        studyRooms: prev.studyRooms.map((r) => (r.id === roomId ? { ...r, inviteCode: newCode } : r)),
      }));
      return { inviteCode: newCode };
    },
    [user?.name, store.isTrialMode, initialStore]
  );

  const leaveStudyRoom = useCallback(
    async (roomId) => {
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/leave`,
        { method: "POST" },
        () => ({ deleted: false }),
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) return false;
      setStore((prev) => ({
        ...prev,
        studyRooms: prev.studyRooms.filter((r) => r.id !== roomId),
      }));
      return res.data || true;
    },
    [store.isTrialMode, initialStore]
  );

  const deleteStudyRoom = useCallback(
    async (roomId) => {
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}`,
        { method: "DELETE" },
        () => ({ deleted: true }),
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) return false;
      setStore((prev) => ({
        ...prev,
        studyRooms: prev.studyRooms.filter((r) => r.id !== roomId),
      }));
      return true;
    },
    [store.isTrialMode, initialStore]
  );

  const updateRoomMember = useCallback(
    async (roomId, memberId, patch) => {
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/members/${memberId}`,
        { method: "PATCH", body: JSON.stringify(patch) },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) return null;
      if (res.fromServer && res.data) {
        const updated = normalizeRoom(res.data, user?.name || "You");
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) => (r.id === roomId ? updated : r)),
        }));
        return updated;
      }
      setStore((prev) => ({
        ...prev,
        studyRooms: prev.studyRooms.map((r) =>
          r.id !== roomId
            ? r
            : {
                ...r,
                peers: (r.peers || []).map((p) =>
                  String(p.id) === String(memberId) ? { ...p, ...patch } : p
                ),
              }
        ),
      }));
      return true;
    },
    [user?.name, store.isTrialMode, initialStore]
  );

  const kickRoomMember = useCallback(
    async (roomId, memberId, { ban = false } = {}) => {
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/members/${memberId}/kick`,
        { method: "POST", body: JSON.stringify({ ban }) },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) return null;
      if (res.fromServer && res.data) {
        const updated = normalizeRoom(res.data, user?.name || "You");
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) => (r.id === roomId ? updated : r)),
        }));
        return updated;
      }
      setStore((prev) => ({
        ...prev,
        studyRooms: prev.studyRooms.map((r) =>
          r.id !== roomId ? r : { ...r, peers: (r.peers || []).filter((p) => String(p.id) !== String(memberId)) }
        ),
      }));
      return true;
    },
    [user?.name, store.isTrialMode, initialStore]
  );

  const sendRoomMessage = useCallback(
    async (roomId, text, sender = null, { replyTo = null, mentions = [] } = {}) => {
      const clean = text.trim();
      if (!clean) return null;
      const senderName = sender || user?.name || "You";
      const clientMessageId = `cid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/messages`,
        { method: "POST", body: JSON.stringify({ text: clean, clientMessageId, replyTo, mentions }) },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );

      if (!res.ok) {
        setErrorState({ code: res.status || "400", title: "Message Failed", message: res.message });
        return { error: res.message };
      }

      if (res.fromServer && res.data) {
        const updated = normalizeRoom(res.data, user?.name || "You");
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) => (r.id === roomId ? updated : r)),
        }));
        return updated;
      }

      if (store.isTrialMode || initialStore) {
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) =>
            r.id === roomId
              ? {
                  ...r,
                  messages: [
                    ...(r.messages || []),
                    {
                      id: `rm-${Date.now()}`,
                      clientMessageId,
                      sender: senderName,
                      senderId: String(user?.id || "p-self"),
                      type: "chat",
                      text: clean,
                      replyTo,
                      mentions,
                      reactions: [],
                      pinned: false,
                      deleted: false,
                      time: "Just now",
                    },
                  ],
                }
              : r
          ),
        }));
      }
      return true;
    },
    [user?.id, user?.name, store.isTrialMode, initialStore]
  );

  const toggleRoomReaction = useCallback(
    async (roomId, msgId, emoji) => {
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/messages/${msgId}/react`,
        { method: "POST", body: JSON.stringify({ emoji }) },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (res.ok && res.fromServer && res.data) {
        const updated = normalizeRoom(res.data, user?.name || "You");
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) => (r.id === roomId ? updated : r)),
        }));
        return;
      }
      if (store.isTrialMode || initialStore) {
        const uid = String(user?.id || "p-self");
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) =>
            r.id !== roomId
              ? r
              : {
                  ...r,
                  messages: (r.messages || []).map((m) => {
                    if (m.id !== msgId) return m;
                    const list = Array.isArray(m.reactions) ? [...m.reactions] : [];
                    const idx = list.findIndex((x) => x.emoji === emoji);
                    if (idx === -1) list.push({ emoji, userIds: [uid] });
                    else {
                      const has = list[idx].userIds.map(String).includes(uid);
                      const next = has
                        ? list[idx].userIds.filter((id) => String(id) !== uid)
                        : [...list[idx].userIds, uid];
                      if (next.length === 0) list.splice(idx, 1);
                      else list[idx] = { emoji, userIds: next };
                    }
                    return { ...m, reactions: list };
                  }),
                }
          ),
        }));
      }
    },
    [user?.id, user?.name, store.isTrialMode, initialStore]
  );

  const toggleRoomPin = useCallback(
    async (roomId, msgId) => {
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/messages/${msgId}/pin`,
        { method: "POST" },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (res.ok && res.fromServer && res.data) {
        const updated = normalizeRoom(res.data, user?.name || "You");
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) => (r.id === roomId ? updated : r)),
        }));
        return;
      }
      if (store.isTrialMode || initialStore) {
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) =>
            r.id !== roomId
              ? r
              : {
                  ...r,
                  messages: (r.messages || []).map((m) =>
                    m.id === msgId ? { ...m, pinned: !m.pinned } : m
                  ),
                }
          ),
        }));
      }
    },
    [user?.name, store.isTrialMode, initialStore]
  );

  const deleteRoomMessage = useCallback(
    async (roomId, msgId) => {
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/messages/${msgId}`,
        { method: "DELETE" },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (res.ok && res.fromServer && res.data) {
        const updated = normalizeRoom(res.data, user?.name || "You");
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) => (r.id === roomId ? updated : r)),
        }));
        return;
      }
      if (store.isTrialMode || initialStore) {
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) =>
            r.id !== roomId
              ? r
              : {
                  ...r,
                  messages: (r.messages || []).map((m) =>
                    m.id === msgId ? { ...m, deleted: true, text: "This message was deleted", pinned: false } : m
                  ),
                }
          ),
        }));
      }
    },
    [user?.name, store.isTrialMode, initialStore]
  );

  const addRoomGoal = useCallback(
    async (roomId, title) => {
      const clean = title.trim();
      if (!clean) return null;
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/goals`,
        { method: "POST", body: JSON.stringify({ title: clean }) },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (res.ok && res.fromServer && res.data) {
        const updated = normalizeRoom(res.data, user?.name || "You");
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) => (r.id === roomId ? updated : r)),
        }));
        return updated;
      }
      if (store.isTrialMode || initialStore) {
        const goal = { id: `goal-${Date.now()}`, title: clean, done: false, createdByName: user?.name || "You" };
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) =>
            r.id === roomId ? { ...r, goals: [...(r.goals || []), goal] } : r
          ),
        }));
      }
      return true;
    },
    [user?.name, store.isTrialMode, initialStore]
  );

  const toggleRoomGoal = useCallback(
    async (roomId, goalId, done) => {
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/goals/${goalId}`,
        { method: "PATCH", body: JSON.stringify({ done }) },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (res.ok && res.fromServer && res.data) {
        const updated = normalizeRoom(res.data, user?.name || "You");
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) => (r.id === roomId ? updated : r)),
        }));
        return;
      }
      if (store.isTrialMode || initialStore) {
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) =>
            r.id !== roomId
              ? r
              : {
                  ...r,
                  goals: (r.goals || []).map((g) =>
                    g.id === goalId ? { ...g, done: done !== undefined ? Boolean(done) : !g.done } : g
                  ),
                }
          ),
        }));
      }
    },
    [user?.name, store.isTrialMode, initialStore]
  );

  const deleteRoomGoal = useCallback(
    async (roomId, goalId) => {
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/goals/${goalId}`,
        { method: "DELETE" },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (res.ok && res.fromServer && res.data) {
        const updated = normalizeRoom(res.data, user?.name || "You");
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) => (r.id === roomId ? updated : r)),
        }));
        return;
      }
      if (store.isTrialMode || initialStore) {
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) =>
            r.id !== roomId ? r : { ...r, goals: (r.goals || []).filter((g) => g.id !== goalId) }
          ),
        }));
      }
    },
    [user?.name, store.isTrialMode, initialStore]
  );

  const shareRoomAsset = useCallback(
    async (roomId, { assetType, assetId, title, course }) => {
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/assets`,
        { method: "POST", body: JSON.stringify({ assetType, assetId, title, course }) },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) {
        setErrorState({ code: res.status || "400", title: "Share Asset Failed", message: res.message });
        return null;
      }
      if (res.fromServer && res.data) {
        const updated = normalizeRoom(res.data, user?.name || "You");
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) => (r.id === roomId ? updated : r)),
        }));
        return updated;
      }
      if (store.isTrialMode || initialStore) {
        const assetRecord = {
          id: `asset-${Date.now()}`,
          assetType,
          assetId,
          title: title || `Shared ${assetType}`,
          course: course || "General",
          sharedById: String(user?.id || "p-self"),
          sharedByName: user?.name || "You",
        };
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) =>
            r.id !== roomId
              ? r
              : {
                  ...r,
                  sharedAssets: [assetRecord, ...(r.sharedAssets || [])],
                  messages: [
                    ...(r.messages || []),
                    {
                      id: `rm-asset-${Date.now()}`,
                      sender: user?.name || "You",
                      type: "asset",
                      text: `Shared a live read-only ${assetType.toUpperCase()}: "${assetRecord.title}"`,
                      assetRef: assetRecord,
                      time: "Just now",
                    },
                  ],
                }
          ),
        }));
      }
      return true;
    },
    [user?.id, user?.name, store.isTrialMode, initialStore]
  );

  const revokeRoomAsset = useCallback(
    async (roomId, sharedAssetId) => {
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/assets/${sharedAssetId}`,
        { method: "DELETE" },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (res.ok && res.fromServer && res.data) {
        const updated = normalizeRoom(res.data, user?.name || "You");
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) => (r.id === roomId ? updated : r)),
        }));
        return;
      }
      if (store.isTrialMode || initialStore) {
        setStore((prev) => ({
          ...prev,
          studyRooms: prev.studyRooms.map((r) =>
            r.id !== roomId
              ? r
              : { ...r, sharedAssets: (r.sharedAssets || []).filter((a) => a.id !== sharedAssetId) }
          ),
        }));
      }
    },
    [user?.name, store.isTrialMode, initialStore]
  );

  const fetchRoomSharedAsset = useCallback(
    async (roomId, sharedAsset) => {
      if (store.isTrialMode || initialStore) {
        const map = {
          note: store.notes.find((n) => n.id === sharedAsset.assetId),
          deck: store.decks.find((d) => d.id === sharedAsset.assetId),
          quiz: store.quizzes.find((q) => q.id === sharedAsset.assetId),
          rag: store.ragDocs.find((r) => r.id === sharedAsset.assetId),
        };
        return { sharedAsset, content: map[sharedAsset.assetType] || null, readOnly: true };
      }
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/assets/${sharedAsset.id}`,
        { method: "GET" },
        null,
        { allowFallback: false }
      );
      return res.ok ? res.data : { error: res.message || "Asset unavailable" };
    },
    [store.isTrialMode, store.notes, store.decks, store.quizzes, store.ragDocs, initialStore]
  );

  const syncRoomTimerState = useCallback(
    async (roomId, payload) => {
      if (store.isTrialMode || initialStore) return payload;
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/timer`,
        { method: "POST", body: JSON.stringify(payload) },
        null,
        { allowFallback: false }
      );
      return res.ok ? res.data : null;
    },
    [store.isTrialMode, initialStore]
  );

  const startRoomBattle = useCallback(
    async (roomId, payload = {}) => {
      if (store.isTrialMode || initialStore) {
        return { activeBattle: { battleId: `battle-${Date.now()}`, status: "active", ...payload }, leaderboard: [] };
      }
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/battle/start`,
        { method: "POST", body: JSON.stringify(payload) },
        null,
        { allowFallback: false }
      );
      return res.ok ? res.data : null;
    },
    [store.isTrialMode, initialStore]
  );

  const rematchRoomBattle = useCallback(
    async (roomId) => {
      if (store.isTrialMode || initialStore) {
        return { activeBattle: { battleId: `battle-${Date.now()}`, status: "active" }, leaderboard: [] };
      }
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/battle/rematch`,
        { method: "POST" },
        null,
        { allowFallback: false }
      );
      return res.ok ? res.data : null;
    },
    [store.isTrialMode, initialStore]
  );

  const submitBattleAnswer = useCallback(
    async (roomId, questionId, isCorrect, { battleId = "", roundIndex = 0 } = {}) => {
      if (store.isTrialMode || initialStore) return null;
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/battle/answer`,
        { method: "POST", body: JSON.stringify({ questionId, isCorrect, battleId, roundIndex }) },
        null,
        { allowFallback: false }
      );
      return res.ok ? res.data : null;
    },
    [store.isTrialMode, initialStore]
  );

  // --- Section 11: Onboarding & Billing ---
  const completeOnboarding = useCallback(
    async (prefs) => {
      setStore((prev) => ({
        ...prev,
        onboardingComplete: true,
        preferences: { ...prev.preferences, ...prefs },
      }));
      if (!store.isTrialMode && !initialStore) {
        await syncWithServerOrLocal(
          "/api/onboarding",
          { method: "POST", body: JSON.stringify(prefs) },
          null,
          { allowFallback: false }
        );
      }
    },
    [store.isTrialMode, initialStore]
  );

  const upgradePlan = useCallback(
    async (planId = "pro", { interval = "yearly", currency = "INR", couponCode = "" } = {}) => {
      if (!store.isTrialMode && !initialStore && planId !== "free") {
        try {
          await apiFetch("/api/billing/checkout/preview", {
            method: "POST",
            body: JSON.stringify({ planId, billingCycle: interval, currency, couponCode }),
          });
        } catch {
          // Non-fatal preview
        }
      }
      setStore((prev) => ({
        ...prev,
        quota: {
          ...prev.quota,
          planId,
          quizzesLimit: planId === "premium" ? 9999 : planId === "pro" ? 999 : 5,
          ragDocsLimit: planId === "premium" ? 9999 : planId === "pro" ? 50 : 3,
        },
      }));
      setPaywallState({ open: false, reason: "" });
    },
    [store.isTrialMode, initialStore]
  );

  const triggerSimulatedError = useCallback((err) => {
    setErrorState(err);
  }, []);

  const clearSimulatedError = useCallback(() => setErrorState(null), []);

  const resetWorkspace = useCallback(() => {
    if (isTrialUser) {
      const fresh = createInitialWorkspaceStore();
      setStore(fresh);
      saveWorkspaceStore(fresh);
    } else {
      refreshWorkspace();
    }
  }, [isTrialUser, refreshWorkspace]);

  const value = {
    store,
    setStore,
    isTrialUser,
    refreshWorkspace,
    activeCourse,
    setActiveCourse,
    totalDueCards,
    captureOpen,
    setCaptureOpen,
    captureMode,
    setCaptureMode,
    openCaptureModal,
    paywallState,
    setPaywallState,
    synthesisJob,
    setSynthesisJob,
    flashcardJob,
    setFlashcardJob,
    ragJob,
    setRagJob,
    synthesisToast,
    dismissSynthesisToast,
    notifications: visibleNotifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    clearNotifications,
    soundEnabled,
    toggleNotificationSound,
    pushPermission,
    showPushFallbackPrompt,
    dismissPushFallbackPrompt,
    requestBrowserNotifications,
    errorState,
    triggerSimulatedError,
    clearSimulatedError,
    timerSeconds,
    timerRunning,
    activeFocusBlockId,
    toggleTimer,
    resetTimer,
    lastQuizResult,
    synthesizeMaterial,
    createManualNote,
    updateNote,
    togglePinNote,
    deleteNote,
    generateNoteMindMap,
    createFolder,
    renameFolder,
    deleteFolder,
    moveNoteToFolder,
    renameNote,
    shareNoteLink,
    fetchSharedNote,
    openDailyNote,
    fetchNoteVersions,
    restoreNoteVersion,
    cloneCuratedPack,
    generateSlideDeck,
    latestSlideDeck,
    setLatestSlideDeck,
    gradeFlashcard,
    createDeck,
    deleteDeck,
    generateAiFlashcardDeck,
    addFlashcardToDeck,
    updateFlashcardInDeck,
    deleteFlashcardFromDeck,
    importFlashcardsCsv,
    bulkUpdateFlashcards,
    importFormattedFlashcards,
    addOcclusionMask,
    saveOcclusionDiagram,
    removeOcclusionMask,
    createQuizAndSubmit,
    addCustomQuiz,
    resetQuizAttempts,
    deleteQuiz,
    remediateQuizMissed,
    uploadRagDocument,
    addRagSource,
    toggleRagSource,
    removeRagSource,
    renameRagDocument,
    deleteRagDocument,
    sendRagPrompt,
    clearRagChat,
    pinRagMessageToNote,
    generateRagStudioArtifact,
    saveRagStudioArtifactToWorkspace,
    generatePodcastEpisode,
    interruptPodcastHost,
    addTimetableEvent,
    updateTimetableEvent,
    deleteTimetableEvent,
    startFocusForBlock,
    fetchFreeSlots,
    previewAutoSchedule,
    commitAutoSchedule,
    importTimetableIcs,
    fetchTimetableAnalytics,
    toggleExamTask,
    addExamTask,
    generateAiExamPlan,
    searchAcademicDois,
    togglePinDoi,
    discoverStudyRooms,
    previewRoomInvite,
    createStudyRoom,
    joinStudyRoom,
    joinPublicStudyRoom,
    updateStudyRoom,
    regenerateRoomInvite,
    leaveStudyRoom,
    deleteStudyRoom,
    updateRoomMember,
    kickRoomMember,
    sendRoomMessage,
    toggleRoomReaction,
    toggleRoomPin,
    deleteRoomMessage,
    addRoomGoal,
    toggleRoomGoal,
    deleteRoomGoal,
    shareRoomAsset,
    revokeRoomAsset,
    fetchRoomSharedAsset,
    syncRoomTimerState,
    startRoomBattle,
    rematchRoomBattle,
    submitBattleAnswer,
    completeOnboarding,
    upgradePlan,
    resetWorkspace,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
