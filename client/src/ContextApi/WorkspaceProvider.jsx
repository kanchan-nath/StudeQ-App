import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import WorkspaceContext from "./WorkspaceContext.js";
import useUser from "./useUser.js";
import {
  loadWorkspaceStore,
  saveWorkspaceStore,
  createInitialWorkspaceStore,
  createEmptyWorkspaceStore,
  hydrateWorkspaceFromServer,
  syncWithServerOrLocal,
  applyCardGradeToStore,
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
} from "../lib/workspaceEngine.js";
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

const DEFAULT_FOCUS_SECONDS = 25 * 60;
const ACTIVE_PDF_JOB_STORAGE_KEY = "studeq_active_pdf_job";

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
  const [paywallState, setPaywallState] = useState({ open: false, reason: "" });
  const [synthesisJob, setSynthesisJob] = useState(null);
  const [synthesisToast, setSynthesisToast] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(() => isNotificationSoundEnabled());
  const [pushPermission, setPushPermission] = useState(() => getEffectivePushPermission());
  const [showPushFallbackPrompt, setShowPushFallbackPrompt] = useState(false);
  const [errorState, setErrorState] = useState(null);
  const [timerSeconds, setTimerSeconds] = useState(DEFAULT_FOCUS_SECONDS);
  const [timerRunning, setTimerRunning] = useState(false);
  const [lastQuizResult, setLastQuizResult] = useState(null);
  const synthesisTimerRef = useRef(null);
  const synthesisJobRef = useRef(null);

  useEffect(() => {
    synthesisJobRef.current = synthesisJob;
  }, [synthesisJob]);

  const refreshWorkspace = useCallback(async () => {
    if (initialStore) return;
    if (!user) {
      setStore(createEmptyWorkspaceStore(null));
      return;
    }
    if (user.isTrial) {
      setStore(loadWorkspaceStore(true, user));
      return;
    }
    setStore((prev) => ({
      ...(prev.isTrialMode ? createEmptyWorkspaceStore(user) : prev),
      isTrialMode: false,
      hydrating: true,
    }));
    const hydrated = await hydrateWorkspaceFromServer(user);
    setStore(hydrated);
  }, [user, initialStore]);

  // Hydrate cleanly whenever authenticated user changes
  useEffect(() => {
    if (initialStore) return;
    let active = true;
    if (!user) {
      setStore(createEmptyWorkspaceStore(null));
      setActiveCourse("All Courses");
      return undefined;
    }
    if (user.isTrial) {
      setStore(loadWorkspaceStore(true, user));
      return undefined;
    }
    setStore({ ...createEmptyWorkspaceStore(user), hydrating: true });
    hydrateWorkspaceFromServer(user).then((hydrated) => {
      if (active) setStore(hydrated);
    });
    return () => {
      active = false;
    };
  }, [user?.id, user?.isTrial, initialStore]);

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
          return DEFAULT_FOCUS_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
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

  // Hydrate persisted notifications & recover any active queued synthesis job after refresh/reopen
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
    try {
      savedJobId = sessionStorage.getItem(ACTIVE_PDF_JOB_STORAGE_KEY);
    } catch {
      savedJobId = null;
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
    socket.on("notification:new", onNotification);

    return () => {
      active = false;
      socket.off("synthesis:progress", onProgress);
      socket.off("synthesis:completed", onCompleted);
      socket.off("synthesis:failed", onFailed);
      socket.off("notification:new", onNotification);
    };
  }, [user?.id, user?.isTrial, initialStore, fetchNotifications, handlePdfJobCompleted, handlePdfJobFailed]);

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

  const totalDueCards = useMemo(() => {
    return (store.decks || []).reduce((sum, deck) => sum + Number(deck.dueCount || 0), 0);
  }, [store.decks]);

  const toggleTimer = useCallback(() => setTimerRunning((r) => !r), []);
  const resetTimer = useCallback(() => {
    setTimerRunning(false);
    setTimerSeconds(DEFAULT_FOCUS_SECONDS);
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

      const localNoteId = `note-${Date.now()}`;
      const localNote = {
        id: localNoteId,
        title: cleanTitle,
        course: targetCourse,
        updatedAt: "Just now",
        retentionScore: 95,
        isPinned: false,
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
        mindMap: {
          center: cleanTitle,
          nodes: [
            { id: "n-a", label: "Core Principle", branch: "Foundation", detail: "Primary concept extracted automatically." },
            { id: "n-b", label: "Exam Trap", branch: "Remediation", detail: "Watch boundary conditions and rate limits." },
          ],
        },
      };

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
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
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
    [store.isTrialMode, store.quota, resolveCourse, initialStore]
  );

  // --- Section 2: Notes & Mind Maps ---
  const togglePinNote = useCallback(
    async (noteId) => {
      const target = store.notes.find((n) => n.id === noteId);
      if (!target) return;
      const nextPinned = !target.isPinned;

      const res = await syncWithServerOrLocal(
        `/api/notes/${noteId}/pin`,
        { method: "PATCH", body: JSON.stringify({ isPinned: nextPinned }) },
        () => ({ ...target, isPinned: nextPinned }),
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) return;
      const updated = res.fromServer ? normalizeNote(res.data) : { ...target, isPinned: nextPinned };
      setStore((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => (n.id === noteId ? updated : n)),
      }));
    },
    [store.notes, store.isTrialMode, initialStore]
  );

  const deleteNote = useCallback(
    async (noteId) => {
      const res = await syncWithServerOrLocal(
        `/api/notes/${noteId}`,
        { method: "DELETE" },
        () => ({}),
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) return false;
      setStore((prev) => ({
        ...prev,
        notes: prev.notes.filter((n) => n.id !== noteId),
      }));
      return true;
    },
    [store.isTrialMode, initialStore]
  );

  const generateNoteMindMap = useCallback(
    async (noteId) => {
      const res = await syncWithServerOrLocal(
        `/api/notes/${noteId}/mindmap`,
        { method: "POST" },
        () => null,
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (res.quotaExceeded) {
        setPaywallState({ open: true, reason: "Credits exhausted for Mind Map generation." });
        return null;
      }
      if (res.ok && res.fromServer && res.data) {
        const updated = normalizeNote(res.data);
        setStore((prev) => ({
          ...prev,
          notes: prev.notes.map((n) => (n.id === noteId ? updated : n)),
        }));
        return updated;
      }
      return null;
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
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );

      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "Deck Save Failed", message: res.message });
        return null;
      }

      const saved = res.fromServer ? normalizeDeck(res.data) : localDeck;
      setStore((prev) => ({ ...prev, decks: [saved, ...prev.decks] }));
      return saved;
    },
    [resolveCourse, store.isTrialMode, initialStore]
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
        () => ({
          id: occId || `occ-${Date.now()}`,
          title,
          course: targetCourse,
          masks: [{ id: `m-${Date.now()}`, label, x, y, w, h, revealed: false }],
        }),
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
    [resolveCourse, store.isTrialMode, initialStore]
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
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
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
      setStore((prev) => ({ ...prev, quizzes: [saved, ...prev.quizzes] }));
      return saved;
    },
    [store.quizzes, resolveCourse, store.isTrialMode, initialStore]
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
    async ({ title = "", rawText = "", file = null, course = "All Courses" }) => {
      const targetCourse = resolveCourse(course);
      if (store.isTrialMode || initialStore) {
        const localDoc = {
          id: `rag-${Date.now()}`,
          title: title.trim() || file?.name || "Uploaded Study Source.pdf",
          course: targetCourse,
          pages: 1,
          vectors: 12,
          updatedAt: "Just now",
          pageExcerpts: { 1: rawText.trim() || "Indexed study material ready for cited Q&A." },
          messages: [
            {
              id: `msg-${Date.now()}`,
              role: "assistant",
              text: "Indexed source ready. Ask any question to see cited passages [p. 1].",
              citations: [1],
            },
          ],
        };
        setStore((prev) => ({ ...prev, ragDocs: [localDoc, ...prev.ragDocs] }));
        return localDoc;
      }

      let options;
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        if (title.trim()) fd.append("title", title.trim());
        fd.append("course", targetCourse);
        if (rawText.trim()) fd.append("rawText", rawText.trim());
        options = { method: "POST", body: fd };
      } else {
        options = {
          method: "POST",
          body: JSON.stringify({
            title: title.trim() || "Study Source",
            course: targetCourse,
            rawText: rawText.trim(),
          }),
        };
      }

      const res = await syncWithServerOrLocal("/api/rag/upload", options, null, { allowFallback: false });
      if (res.quotaExceeded) {
        setPaywallState({ open: true, reason: "Credits exhausted for RAG PDF indexing." });
        return null;
      }
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "RAG Upload Failed", message: res.message });
        return null;
      }
      const saved = normalizeRagDoc(res.data);
      setStore((prev) => ({
        ...prev,
        quota: { ...prev.quota, ragDocsUsed: prev.ragDocs.length + 1 },
        ragDocs: [saved, ...prev.ragDocs],
      }));
      return saved;
    },
    [resolveCourse, store.isTrialMode, initialStore]
  );

  const sendRagPrompt = useCallback(
    async (docId, prompt) => {
      const clean = prompt.trim();
      if (!clean) return null;

      if (store.isTrialMode || initialStore) {
        setStore((prev) => ({
          ...prev,
          ragDocs: prev.ragDocs.map((doc) => {
            if (doc.id !== docId) return doc;
            const firstPage = Number(Object.keys(doc.pageExcerpts || { 1: "" })[0] || 1);
            return {
              ...doc,
              messages: [
                ...(doc.messages || []),
                { id: `u-${Date.now()}`, role: "user", text: clean },
                {
                  id: `a-${Date.now() + 1}`,
                  role: "assistant",
                  text: `Grounded answer for "${clean}": Verified against ${doc.title} — see [p. ${firstPage}] for primary derivation and experimental conditions.`,
                  citations: [firstPage],
                },
              ],
            };
          }),
        }));
        return { ok: true };
      }

      // Optimistic user message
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
        { method: "POST", body: JSON.stringify({ query: clean, mode: "strict" }) },
        null,
        { allowFallback: false }
      );

      if (res.quotaExceeded) {
        setPaywallState({ open: true, reason: "Credits exhausted for RAG query." });
        return null;
      }
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "RAG Query Failed", message: res.message });
        return null;
      }

      const answerText = res.data?.answer || res.data?.text || "Answer generated.";
      const citations = Array.isArray(res.data?.citations) ? res.data.citations : [];
      setStore((prev) => ({
        ...prev,
        ragDocs: prev.ragDocs.map((doc) =>
          doc.id === docId
            ? {
                ...doc,
                messages: [
                  ...(doc.messages || []),
                  {
                    id: `a-${Date.now()}`,
                    role: "assistant",
                    text: answerText,
                    citations,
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
      const payload = {
        ...ev,
        course: targetCourse,
        durationMin: Number(ev.durationMin || 45),
        startIso: ev.startIso || new Date().toISOString(),
        endIso:
          ev.endIso ||
          new Date(Date.now() + Number(ev.durationMin || 45) * 60000).toISOString(),
      };
      const res = await syncWithServerOrLocal(
        "/api/timetable",
        { method: "POST", body: JSON.stringify(payload) },
        () => ({ id: `tt-${Date.now()}`, ...payload }),
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) {
        setErrorState({ code: res.status || "ERROR", title: "Timetable Save Failed", message: res.message });
        return null;
      }
      const saved = res.fromServer ? normalizeTimetableEvent(res.data) : res.data;
      setStore((prev) => ({ ...prev, timetableEvents: [...prev.timetableEvents, saved] }));
      return saved;
    },
    [resolveCourse, store.isTrialMode, initialStore]
  );

  const deleteTimetableEvent = useCallback(
    async (eventId) => {
      const res = await syncWithServerOrLocal(
        `/api/timetable/${eventId}`,
        { method: "DELETE" },
        () => ({}),
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) return false;
      setStore((prev) => ({
        ...prev,
        timetableEvents: prev.timetableEvents.filter((ev) => ev.id !== eventId),
      }));
      return true;
    },
    [store.isTrialMode, initialStore]
  );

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

  // --- Section 7: Study Rooms & Quiz Battle ---
  const createStudyRoom = useCallback(
    async ({ name, course = "All Courses" }) => {
      const targetCourse = resolveCourse(course);
      const res = await syncWithServerOrLocal(
        "/api/rooms",
        { method: "POST", body: JSON.stringify({ name: name.trim(), course: targetCourse }) },
        () => ({
          id: `room-${Date.now()}`,
          name: name.trim(),
          course: targetCourse,
          inviteCode: `STQ-${String(Date.now()).slice(-6)}`,
          peers: [{ id: "p-self", name: user?.name || "You", initials: (user?.name || "YO").slice(0, 2).toUpperCase(), streak: store.streakDays, status: "Focused" }],
          messages: [],
        }),
        { allowFallback: store.isTrialMode || Boolean(initialStore) }
      );
      if (!res.ok) return null;
      const saved = res.fromServer ? normalizeRoom(res.data, user?.name || "You") : res.data;
      setStore((prev) => ({ ...prev, studyRooms: [saved, ...prev.studyRooms] }));
      return saved;
    },
    [resolveCourse, user?.name, store.streakDays, store.isTrialMode, initialStore]
  );

  const joinStudyRoom = useCallback(
    async (inviteCode) => {
      const res = await syncWithServerOrLocal(
        "/api/rooms/join",
        { method: "POST", body: JSON.stringify({ inviteCode: inviteCode.trim() }) },
        null,
        { allowFallback: false }
      );
      if (!res.ok) {
        setErrorState({ code: res.status || "404", title: "Room Join Failed", message: res.message });
        return null;
      }
      const saved = normalizeRoom(res.data, user?.name || "You");
      setStore((prev) => ({
        ...prev,
        studyRooms: [saved, ...prev.studyRooms.filter((r) => r.id !== saved.id)],
      }));
      return saved;
    },
    [user?.name]
  );

  const sendRoomMessage = useCallback(
    async (roomId, text, sender = null) => {
      const clean = text.trim();
      if (!clean) return;
      const senderName = sender || user?.name || "You";

      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/messages`,
        { method: "POST", body: JSON.stringify({ text: clean }) },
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
            r.id === roomId
              ? {
                  ...r,
                  messages: [
                    ...r.messages,
                    { id: `rm-${Date.now()}`, sender: senderName, text: clean, time: "Just now" },
                  ],
                }
              : r
          ),
        }));
      }
    },
    [user?.name, store.isTrialMode, initialStore]
  );

  const submitBattleAnswer = useCallback(
    async (roomId, questionId, isCorrect) => {
      if (store.isTrialMode || initialStore) return null;
      const res = await syncWithServerOrLocal(
        `/api/rooms/${roomId}/battle/answer`,
        { method: "POST", body: JSON.stringify({ questionId, isCorrect }) },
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
    isTrialUser,
    refreshWorkspace,
    activeCourse,
    setActiveCourse,
    totalDueCards,
    captureOpen,
    setCaptureOpen,
    paywallState,
    setPaywallState,
    synthesisJob,
    setSynthesisJob,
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
    toggleTimer,
    resetTimer,
    lastQuizResult,
    synthesizeMaterial,
    togglePinNote,
    deleteNote,
    generateNoteMindMap,
    gradeFlashcard,
    createDeck,
    deleteDeck,
    addOcclusionMask,
    createQuizAndSubmit,
    addCustomQuiz,
    resetQuizAttempts,
    deleteQuiz,
    remediateQuizMissed,
    uploadRagDocument,
    sendRagPrompt,
    generatePodcastEpisode,
    interruptPodcastHost,
    addTimetableEvent,
    deleteTimetableEvent,
    toggleExamTask,
    addExamTask,
    generateAiExamPlan,
    searchAcademicDois,
    togglePinDoi,
    createStudyRoom,
    joinStudyRoom,
    sendRoomMessage,
    submitBattleAnswer,
    completeOnboarding,
    upgradePlan,
    resetWorkspace,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
