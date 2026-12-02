import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import WorkspaceContext from "./WorkspaceContext.js";
import {
  loadWorkspaceStore,
  saveWorkspaceStore,
  createInitialWorkspaceStore,
  syncWithServerOrLocal,
  applyCardGradeToStore,
} from "../lib/workspaceApi.js";
import { scoreQuizSubmission } from "../lib/workspaceEngine.js";

const DEFAULT_FOCUS_SECONDS = 25 * 60;

export default function WorkspaceProvider({ children, initialStore = null }) {
  const [store, setStore] = useState(() => initialStore || loadWorkspaceStore());
  const [activeCourse, setActiveCourse] = useState("All Courses");
  const [captureOpen, setCaptureOpen] = useState(false);
  const [paywallState, setPaywallState] = useState({ open: false, reason: "" });
  const [synthesisJob, setSynthesisJob] = useState(null);
  const [errorState, setErrorState] = useState(null);
  const [timerSeconds, setTimerSeconds] = useState(DEFAULT_FOCUS_SECONDS);
  const [timerRunning, setTimerRunning] = useState(false);
  const [lastQuizResult, setLastQuizResult] = useState(null);
  const synthesisTimerRef = useRef(null);

  useEffect(() => {
    saveWorkspaceStore(store);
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
    return () => {
      if (synthesisTimerRef.current) clearTimeout(synthesisTimerRef.current);
    };
  }, []);

  const totalDueCards = useMemo(() => {
    return (store.decks || []).reduce((sum, deck) => sum + Number(deck.dueCount || 0), 0);
  }, [store.decks]);

  const toggleTimer = useCallback(() => setTimerRunning((r) => !r), []);
  const resetTimer = useCallback(() => {
    setTimerRunning(false);
    setTimerSeconds(DEFAULT_FOCUS_SECONDS);
  }, []);

  const synthesizeMaterial = useCallback(
    async ({ sourceType = "PDF", title = "", rawText = "", course = "Organic Chemistry II" }) => {
      if (
        store.quota.planId === "free" &&
        store.quota.quizzesUsed >= store.quota.quizzesLimit
      ) {
        setPaywallState({
          open: true,
          reason: `Free Tier monthly limit reached (${store.quota.quizzesUsed}/${store.quota.quizzesLimit} syntheses used). Upgrade to unlock unlimited AI generation.`,
        });
        return { blockedByQuota: true };
      }

      const cleanTitle =
        title.trim() ||
        (rawText.trim() ? rawText.trim().slice(0, 48) : `${sourceType} Synthesis Session`);

      setSynthesisJob({
        title: cleanTitle,
        sourceType,
        course,
        stage: 1,
        progress: 28,
        background: false,
      });

      const createdNoteId = `note-${Date.now()}`;
      const finishSynthesis = () => {
        setStore((prev) => ({
          ...prev,
          xp: prev.xp + 30,
          quota: {
            ...prev.quota,
            quizzesUsed: prev.quota.quizzesUsed + 1,
          },
          notes: [
            {
              id: createdNoteId,
              title: cleanTitle,
              course: course === "All Courses" ? "Organic Chemistry II" : course,
              updatedAt: "Just now",
              retentionScore: 95,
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
            },
            ...prev.notes,
          ],
        }));
        setSynthesisJob(null);
      };

      const res = await syncWithServerOrLocal(
        "/api/notes",
        {
          method: "POST",
          body: JSON.stringify({ title: cleanTitle, sourceType, content: rawText, course }),
        },
        () => ({ id: createdNoteId })
      );

      if (res.quotaExceeded) {
        setSynthesisJob(null);
        setPaywallState({ open: true, reason: "Server quota exceeded (402). Upgrade to continue." });
        return { blockedByQuota: true };
      }

      await new Promise((resolve) => {
        synthesisTimerRef.current = setTimeout(() => {
          finishSynthesis();
          resolve();
        }, 450);
      });

      return { id: createdNoteId };
    },
    [store.quota]
  );

  const gradeFlashcard = useCallback((deckId, cardId, rating) => {
    setStore((prev) => applyCardGradeToStore(prev, deckId, cardId, rating));
  }, []);

  const createDeck = useCallback(({ title, course, cards }) => {
    const newDeck = {
      id: `deck-${Date.now()}`,
      title,
      course: course === "All Courses" ? "Organic Chemistry II" : course,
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
    setStore((prev) => ({ ...prev, decks: [newDeck, ...prev.decks] }));
    return newDeck;
  }, []);

  const createQuizAndSubmit = useCallback((quizId, answers) => {
    const quiz = store.quizzes.find((q) => q.id === quizId) || store.quizzes[0];
    if (!quiz) return null;
    const summary = scoreQuizSubmission(quiz.questions, answers);
    setLastQuizResult({ quizId: quiz.id, title: quiz.title, ...summary });
    setStore((prev) => ({
      ...prev,
      xp: prev.xp + 40,
      quizzes: prev.quizzes.map((q) =>
        q.id === quiz.id ? { ...q, lastScore: summary.percentage } : q
      ),
    }));
    return summary;
  }, [store.quizzes]);

  const addCustomQuiz = useCallback(({ title, course, questionCount = 3, difficulty = "Apply" }) => {
    const templateQuestions = store.quizzes[0]?.questions || [];
    const newQuiz = {
      id: `quiz-${Date.now()}`,
      title: title || "Custom Adaptive Quiz",
      course: course === "All Courses" ? "Organic Chemistry II" : course,
      durationMinutes: Number(questionCount) * 2,
      lastScore: null,
      questions: templateQuestions.slice(0, Math.min(templateQuestions.length, Number(questionCount) || 3)).map((q, i) => ({
        ...q,
        id: `q-${Date.now()}-${i}`,
        bloomLevel: difficulty,
      })),
    };
    setStore((prev) => ({ ...prev, quizzes: [newQuiz, ...prev.quizzes] }));
    return newQuiz;
  }, [store.quizzes]);

  const addTimetableEvent = useCallback((ev) => {
    const newEv = {
      id: `tt-${Date.now()}`,
      ...ev,
      startIso: ev.startIso || "2026-12-10T10:00:00Z",
      endIso: ev.endIso || "2026-12-10T10:50:00Z",
    };
    setStore((prev) => ({ ...prev, timetableEvents: [...prev.timetableEvents, newEv] }));
    return newEv;
  }, []);

  const toggleExamTask = useCallback((taskId) => {
    setStore((prev) => ({
      ...prev,
      examPlan: {
        ...prev.examPlan,
        tasks: prev.examPlan.tasks.map((t) =>
          t.id === taskId ? { ...t, done: !t.done } : t
        ),
      },
    }));
  }, []);

  const addExamTask = useCallback((title, due = "Dec 14") => {
    if (!title?.trim()) return;
    setStore((prev) => ({
      ...prev,
      examPlan: {
        ...prev.examPlan,
        tasks: [
          ...prev.examPlan.tasks,
          { id: `task-${Date.now()}`, title: title.trim(), due, weight: 2, done: false },
        ],
      },
    }));
  }, []);

  const sendRagPrompt = useCallback((docId, prompt) => {
    const clean = prompt.trim();
    if (!clean) return;
    setStore((prev) => ({
      ...prev,
      ragDocs: prev.ragDocs.map((doc) => {
        if (doc.id !== docId) return doc;
        const firstPage = Number(Object.keys(doc.pageExcerpts || { 14: "" })[0] || 14);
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
  }, []);

  const togglePinDoi = useCallback((doi) => {
    setStore((prev) => ({
      ...prev,
      doiCatalog: prev.doiCatalog.map((item) =>
        item.doi === doi ? { ...item, pinned: !item.pinned } : item
      ),
    }));
  }, []);

  const sendRoomMessage = useCallback((roomId, text, sender = "Kanchan") => {
    const clean = text.trim();
    if (!clean) return;
    setStore((prev) => ({
      ...prev,
      studyRooms: prev.studyRooms.map((r) =>
        r.id === roomId
          ? {
              ...r,
              messages: [
                ...r.messages,
                { id: `rm-${Date.now()}`, sender, text: clean, time: "Just now" },
              ],
            }
          : r
      ),
    }));
  }, []);

  const completeOnboarding = useCallback((prefs) => {
    setStore((prev) => ({
      ...prev,
      onboardingComplete: true,
      preferences: { ...prev.preferences, ...prefs },
    }));
  }, []);

  const upgradePlan = useCallback((planId = "pro") => {
    setStore((prev) => ({
      ...prev,
      quota: {
        ...prev.quota,
        planId,
        quizzesLimit: planId === "premium" ? 9999 : 999,
        ragDocsLimit: planId === "premium" ? 9999 : 50,
      },
    }));
    setPaywallState({ open: false, reason: "" });
  }, []);

  const triggerSimulatedError = useCallback((err) => {
    setErrorState(err);
  }, []);

  const clearSimulatedError = useCallback(() => setErrorState(null), []);

  const resetWorkspace = useCallback(() => {
    const fresh = createInitialWorkspaceStore();
    setStore(fresh);
    saveWorkspaceStore(fresh);
  }, []);

  const value = {
    store,
    activeCourse,
    setActiveCourse,
    totalDueCards,
    captureOpen,
    setCaptureOpen,
    paywallState,
    setPaywallState,
    synthesisJob,
    setSynthesisJob,
    errorState,
    triggerSimulatedError,
    clearSimulatedError,
    timerSeconds,
    timerRunning,
    toggleTimer,
    resetTimer,
    lastQuizResult,
    synthesizeMaterial,
    gradeFlashcard,
    createDeck,
    createQuizAndSubmit,
    addCustomQuiz,
    addTimetableEvent,
    toggleExamTask,
    addExamTask,
    sendRagPrompt,
    togglePinDoi,
    sendRoomMessage,
    completeOnboarding,
    upgradePlan,
    resetWorkspace,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
