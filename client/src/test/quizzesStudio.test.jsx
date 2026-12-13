import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import WorkspaceProvider from "../ContextApi/WorkspaceProvider.jsx";
import UserContext from "../ContextApi/UserContext.js";
import QuizzesStudioPage from "../pages/workspace/QuizzesStudioPage.jsx";
import { scoreQuizSubmission, buildLocalQuizCoaching } from "../lib/workspaceEngine.js";
import { createInitialWorkspaceStore } from "../lib/workspaceApi.js";

const SAMPLE_QUESTIONS = [
  {
    id: "q-1",
    topic: "SN2 Kinetics",
    bloomLevel: "Apply",
    prompt: "Doubling [CH3Br] and tripling [NaCN] changes the SN2 rate by:",
    options: ["2x", "3x", "6x", "No change"],
    correctOption: 2,
    explanation: "Rate = k[Substrate][Nucleophile] -> 2 x 3 = 6x.",
    citation: "Ch7 [p. 14]",
  },
  {
    id: "q-2",
    topic: "Solvent Effects",
    bloomLevel: "Analyze",
    prompt: "Which solvent pair best accelerates SN2?",
    options: ["Water / Ethanol", "DMSO / Acetone", "Acetic Acid / Methanol", "Hexane / Benzene"],
    correctOption: 1,
    explanation: "Polar aprotic solvents leave anions unsolvated.",
    citation: "Ch7 [p. 19]",
  },
  {
    id: "q-3",
    topic: "SN1 Stereochemistry",
    bloomLevel: "Understand",
    prompt: "Solvolysis of pure (R)-3-bromo-3-methylhexane yields:",
    options: ["100% (R)", "100% (S)", "Racemic mixture", "E2 only"],
    correctOption: 2,
    explanation: "Planar carbocation leads to racemization.",
    citation: "Ch7 [p. 24]",
  },
];

function makeQuizStore(overrides = {}) {
  const base = createInitialWorkspaceStore();
  return {
    ...base,
    quizzes: [
      {
        id: "quiz-unattempted",
        title: "SN2 Timed Mock",
        course: "Organic Chemistry II",
        sourceType: "PDF",
        sourceLabel: "Orgo_Ch7.pdf",
        timerMode: "total",
        durationMinutes: 1,
        secondsPerQuestion: 60,
        markingScheme: { positiveMarks: 4, negativeMarkingEnabled: true, negativeMarks: 1 },
        attemptStatus: "unattempted",
        attemptCount: 0,
        lastScore: null,
        bestScore: null,
        lastAttempt: null,
        attempts: [],
        questions: SAMPLE_QUESTIONS,
      },
      {
        id: "quiz-attempted",
        title: "Cell Cycle Checkpoint",
        course: "Organic Chemistry II",
        sourceType: "YouTube",
        sourceLabel: "Mitosis Lecture",
        timerMode: "total",
        durationMinutes: 10,
        secondsPerQuestion: 60,
        markingScheme: { positiveMarks: 4, negativeMarkingEnabled: true, negativeMarks: 1 },
        attemptStatus: "attempted",
        attemptCount: 2,
        lastScore: 58,
        bestScore: 83,
        lastAttempt: {
          attemptId: "att-2",
          attemptNumber: 2,
          mode: "full",
          totalQuestions: 3,
          attemptedCount: 2,
          unattemptedCount: 1,
          correctCount: 1,
          wrongCount: 1,
          rawMarks: 3,
          maxMarks: 12,
          negativeMarksDeducted: 1,
          percentage: 25,
          accuracyOnAttempted: 50,
          passed: false,
          timeSpentSec: 95,
          timedOut: false,
          topicBreakdown: [
            { topic: "SN2 Kinetics", total: 1, correct: 1, wrong: 0, unattempted: 0, accuracy: 100 },
            { topic: "Solvent Effects", total: 1, correct: 0, wrong: 1, unattempted: 0, accuracy: 0 },
            { topic: "SN1 Stereochemistry", total: 1, correct: 0, wrong: 0, unattempted: 1, accuracy: 0 },
          ],
          weakTopics: [{ topic: "Solvent Effects", accuracy: 0 }],
          missedQuestionIds: ["q-2", "q-3"],
          unattemptedQuestionIds: ["q-3"],
          results: [
            {
              questionId: "q-1",
              topic: "SN2 Kinetics",
              bloomLevel: "Apply",
              selectedOption: 2,
              correctOption: 2,
              isCorrect: true,
              isUnattempted: false,
              marksAwarded: 4,
              explanation: "Rate = k[Substrate][Nucleophile].",
            },
            {
              questionId: "q-2",
              topic: "Solvent Effects",
              bloomLevel: "Analyze",
              selectedOption: 0,
              correctOption: 1,
              isCorrect: false,
              isUnattempted: false,
              marksAwarded: -1,
              explanation: "Polar aprotic solvents leave anions unsolvated.",
            },
            {
              questionId: "q-3",
              topic: "SN1 Stereochemistry",
              bloomLevel: "Understand",
              selectedOption: null,
              correctOption: 2,
              isCorrect: false,
              isUnattempted: true,
              marksAwarded: 0,
              explanation: "Planar carbocation leads to racemization.",
            },
          ],
          aiAdvice: {
            summary: "Attempt #2 netted 3/12 marks with 1 negative deduction.",
            dos: ["Revise Solvent Effects polar aprotic examples before reattempting."],
            donts: ["Avoid guessing on Solvent Effects under -1 negative marking."],
            focusPlan: "1) Review Ch7 p.19 -> 2) Drill FSRS -> 3) Retake missed.",
            source: "llm",
          },
        },
        attempts: [
          {
            attemptId: "att-2",
            attemptNumber: 2,
            mode: "full",
            totalQuestions: 3,
            attemptedCount: 2,
            unattemptedCount: 1,
            correctCount: 1,
            wrongCount: 1,
            rawMarks: 3,
            maxMarks: 12,
            negativeMarksDeducted: 1,
            percentage: 25,
            accuracyOnAttempted: 50,
            passed: false,
            timeSpentSec: 95,
            timedOut: false,
            topicBreakdown: [{ topic: "Solvent Effects", total: 1, correct: 0, accuracy: 0 }],
            weakTopics: [{ topic: "Solvent Effects", accuracy: 0 }],
            missedQuestionIds: ["q-2", "q-3"],
            unattemptedQuestionIds: ["q-3"],
            results: [],
            aiAdvice: {
              summary: "Attempt #2 netted 3/12 marks with 1 negative deduction.",
              dos: ["Revise Solvent Effects polar aprotic examples before reattempting."],
              donts: ["Avoid guessing on Solvent Effects under -1 negative marking."],
              focusPlan: "1) Review Ch7 p.19 -> 2) Drill FSRS -> 3) Retake missed.",
              source: "llm",
            },
          },
          {
            attemptId: "att-1",
            attemptNumber: 1,
            mode: "full",
            totalQuestions: 3,
            attemptedCount: 3,
            unattemptedCount: 0,
            correctCount: 3,
            wrongCount: 0,
            rawMarks: 12,
            maxMarks: 12,
            negativeMarksDeducted: 0,
            percentage: 100,
            accuracyOnAttempted: 100,
            passed: true,
            timeSpentSec: 80,
            timedOut: false,
            topicBreakdown: [{ topic: "SN2 Kinetics", total: 3, correct: 3, accuracy: 100 }],
            weakTopics: [],
            missedQuestionIds: [],
            unattemptedQuestionIds: [],
            results: [],
            aiAdvice: {
              summary: "Attempt #1 achieved a clean 12/12 score.",
              dos: ["Move up to Analyze-level questions."],
              donts: ["Don't skip spaced review."],
              focusPlan: "Retake in 5 days.",
              source: "rule_fallback",
            },
          },
        ],
        questions: SAMPLE_QUESTIONS,
      },
    ],
    ...overrides,
  };
}

function renderQuizzesApp(initialRoute = "/quizzes", initialStore = makeQuizStore()) {
  return render(
    <UserContext.Provider
      value={{
        user: { id: "u1", name: "Trial Task", isTrial: true },
        setUser: vi.fn(),
        loading: false,
        status: "success",
      }}
    >
      <MemoryRouter initialEntries={[initialRoute]}>
        <WorkspaceProvider initialStore={initialStore}>
          <Routes>
            <Route path="/quizzes" element={<QuizzesStudioPage />} />
            <Route path="/quizzes/new" element={<QuizzesStudioPage forceView="create" />} />
            <Route path="/quizzes/:id/run" element={<QuizzesStudioPage forceView="run" />} />
            <Route path="/quizzes/:id/results" element={<QuizzesStudioPage forceView="results" />} />
            <Route path="/flashcards" element={<div>Flashcards Studio</div>} />
          </Routes>
        </WorkspaceProvider>
      </MemoryRouter>
    </UserContext.Provider>
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline test mode")));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Quizzes domain math & deterministic coaching fallback", () => {
  it("computes +4/-1 negative marking with unattempted questions scored as 0", () => {
    const graded = scoreQuizSubmission(
      SAMPLE_QUESTIONS,
      { "q-1": 2, "q-2": 0, "q-3": null },
      { positiveMarks: 4, negativeMarkingEnabled: true, negativeMarks: 1 }
    );

    expect(graded.correctCount).toBe(1);
    expect(graded.wrongCount).toBe(1);
    expect(graded.unattemptedCount).toBe(1);
    expect(graded.attemptedCount).toBe(2);
    expect(graded.rawMarks).toBe(3); // +4 - 1 + 0
    expect(graded.maxMarks).toBe(12);
    expect(graded.negativeMarksDeducted).toBe(1);
    expect(graded.percentage).toBe(25);
    expect(graded.accuracyOnAttempted).toBe(50);
    expect(graded.unattemptedQuestionIds).toEqual(["q-3"]);
    expect(graded.results[2].isUnattempted).toBe(true);
    expect(graded.results[2].marksAwarded).toBe(0);
  });

  it("clamps percentage to 0 when negative marks exceed positive marks", () => {
    const graded = scoreQuizSubmission(
      SAMPLE_QUESTIONS,
      { "q-1": 0, "q-2": 0, "q-3": 0 },
      { positiveMarks: 4, negativeMarkingEnabled: true, negativeMarks: 1 }
    );
    expect(graded.rawMarks).toBe(-3);
    expect(graded.percentage).toBe(0);
    expect(graded.negativeMarksDeducted).toBe(3);
  });

  it("builds concrete data-backed coaching for negative marking & timeout", () => {
    const graded = scoreQuizSubmission(
      SAMPLE_QUESTIONS,
      { "q-1": 2, "q-2": 0 },
      { positiveMarks: 4, negativeMarkingEnabled: true, negativeMarks: 1 }
    );
    const advice = buildLocalQuizCoaching({
      graded,
      markingScheme: { positiveMarks: 4, negativeMarkingEnabled: true, negativeMarks: 1 },
      timeSpentSec: 60,
      timedOut: true,
    });

    expect(advice.source).toBe("rule_fallback");
    expect(advice.summary).toContain("3/12");
    expect(advice.dos.some((d) => /Per-Question Timer/i.test(d))).toBe(true);
    expect(advice.donts.some((d) => /negative marking/i.test(d) && /-1/.test(d))).toBe(true);
  });

  it("warns against leaving blanks when negative marking is OFF", () => {
    const graded = scoreQuizSubmission(
      SAMPLE_QUESTIONS,
      { "q-1": 2 },
      { positiveMarks: 1, negativeMarkingEnabled: false, negativeMarks: 0 }
    );
    const advice = buildLocalQuizCoaching({
      graded,
      markingScheme: { positiveMarks: 1, negativeMarkingEnabled: false, negativeMarks: 0 },
    });
    expect(advice.donts.some((d) => /leave 2 question\(s\) blank/i.test(d))).toBe(true);
  });
});

describe("QuizzesStudioPage UI flows & edge cases", () => {
  it("renders all 6 source tabs and validates empty/invalid inputs cleanly", async () => {
    renderQuizzesApp("/quizzes");

    expect(screen.getByRole("tab", { name: /Topic/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /PDF/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /YouTube/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Audio/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Paste Text/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /StudeQ Note/i })).toBeInTheDocument();

    // Empty Topic validation
    fireEvent.click(screen.getByRole("button", { name: /Generate & Launch Exam/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/at least 2 characters/i);

    // Invalid YouTube URL validation
    fireEvent.click(screen.getByRole("tab", { name: /YouTube/i }));
    fireEvent.change(screen.getByPlaceholderText(/Paste YouTube URL/i), {
      target: { value: "https://example.com/not-youtube" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Generate & Launch Exam/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/valid YouTube video URL/i);
  });

  it("filters Attempted vs Unattempted quizzes and resets an attempted quiz to Unattempted", async () => {
    renderQuizzesApp("/quizzes");

    expect(screen.getByText("SN2 Timed Mock")).toBeInTheDocument();
    expect(screen.getByText("Cell Cycle Checkpoint")).toBeInTheDocument();

    // Filter to Unattempted only
    fireEvent.click(screen.getByRole("button", { name: /Unattempted \(1\)/i }));
    expect(screen.getByText("SN2 Timed Mock")).toBeInTheDocument();
    expect(screen.queryByText("Cell Cycle Checkpoint")).not.toBeInTheDocument();

    // Filter to Attempted only & Reset
    fireEvent.click(screen.getByRole("button", { name: /^Attempted \(1\)$/i }));
    expect(screen.getByText("Cell Cycle Checkpoint")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Reset Cell Cycle Checkpoint to unattempted/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Unattempted \(2\)$/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /^Attempted \(0\)$/i })).toBeInTheDocument();
    });
  });

  it("supports Pause/Resume (hiding questions) and Clear/Unattempt during exam", () => {
    renderQuizzesApp("/quizzes/quiz-unattempted/run");

    // Select option C (6x)
    const optionBtn = screen.getByRole("button", { name: /C\.\s*6x/i });
    fireEvent.click(optionBtn);

    const clearBtn = screen.getByRole("button", { name: /Clear \/ Unattempt/i });
    expect(clearBtn).not.toBeDisabled();

    // Clear / Unattempt removes selection
    fireEvent.click(clearBtn);
    expect(clearBtn).toBeDisabled();

    // Pause hides question stem
    fireEvent.click(screen.getByRole("button", { name: /Pause/i }));
    expect(screen.getByText(/Exam Paused/i)).toBeInTheDocument();
    expect(screen.queryByText(/Doubling \[CH3Br\]/i)).not.toBeInTheDocument();

    // Resume restores question stem
    fireEvent.click(screen.getByRole("button", { name: /Resume Exam/i }));
    expect(screen.getByText(/Doubling \[CH3Br\]/i)).toBeInTheDocument();
  });

  it("auto-submits exam when total timer hits 00:00 and navigates to results with Timed Out badge", async () => {
    vi.useFakeTimers();
    renderQuizzesApp("/quizzes/quiz-unattempted/run");

    expect(screen.getByTestId("quiz-timer-display")).toHaveTextContent("01:00");

    // Advance 61 seconds to expire the 1-minute timer
    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000);
    });

    expect(screen.getByText(/Quiz Diagnostics Report/i)).toBeInTheDocument();
    expect(screen.getByText(/Auto-Submitted \(Time Up\)/i)).toBeInTheDocument();
    expect(screen.getByText(/AI Performance Analysis & Coaching/i)).toBeInTheDocument();
  });

  it("renders AI Do's/Don'ts, Net Marks, and Attempt History switcher on results page", () => {
    renderQuizzesApp("/quizzes/quiz-attempted/results");

    expect(screen.getByText(/3 \/ 12/)).toBeInTheDocument();
    expect(screen.getByText(/Attempt #2 netted 3\/12 marks/i)).toBeInTheDocument();
    expect(screen.getByText(/Revise Solvent Effects polar aprotic examples/i)).toBeInTheDocument();
    expect(screen.getByText(/Avoid guessing on Solvent Effects/i)).toBeInTheDocument();

    // Switch to Attempt #1 in history
    fireEvent.click(screen.getByRole("button", { name: /#1 · 100%/i }));
    expect(screen.getByText(/Attempt #1 achieved a clean 12\/12 score/i)).toBeInTheDocument();
  });

  it("shows empty state instead of fake score when opening results for an unattempted quiz", () => {
    renderQuizzesApp("/quizzes/quiz-unattempted/results");

    expect(screen.getByText(/No attempt recorded yet/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Start Exam Simulator/i })).toBeInTheDocument();
  });

  it("renders inline backtick code snippets as <code> pills with no raw backticks", () => {
    const codeStore = makeQuizStore();
    codeStore.quizzes[0].questions = [
      {
        id: "q-code-1",
        topic: "Array Methods",
        bloomLevel: "Apply",
        prompt: "Given `let nums = [1, 2, 3, 4, 5];` fetch from `https://api.example.com/data`.",
        options: [
          "`nums.filter(n => n % 2 === 0)`",
          "`nums.map(n => n % 2 === 0)`",
        ],
        correctOption: 0,
        explanation: "Use `filter` to keep even values.",
        citation: "JS Docs",
      },
    ];

    const { container } = renderQuizzesApp("/quizzes/quiz-unattempted/run", codeStore);
    const codeNodes = Array.from(container.querySelectorAll("code")).map((el) => el.textContent);

    expect(codeNodes).toContain("let nums = [1, 2, 3, 4, 5];");
    expect(codeNodes).toContain("https://api.example.com/data");
    expect(codeNodes).toContain("nums.filter(n => n % 2 === 0)");
    expect(container.textContent).not.toContain("`let nums");
    expect(container.textContent).not.toContain("`https://api.example.com/data`");
  });

  it("advances per_question timer by exactly 1 question on timeout without double-skipping", async () => {
    vi.useFakeTimers();
    const perQStore = makeQuizStore();
    perQStore.quizzes[0].timerMode = "per_question";
    perQStore.quizzes[0].secondsPerQuestion = 15;

    renderQuizzesApp("/quizzes/quiz-unattempted/run", perQStore);

    expect(screen.getByText(/Question 1 of 3/i)).toBeInTheDocument();
    expect(screen.getByTestId("quiz-timer-display")).toHaveTextContent("Q Timer 00:15");

    // Expire Q1 (15s) -> must land on Q2 (NOT Q3) and reset timer to 00:15
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });

    expect(screen.getByText(/Question 2 of 3/i)).toBeInTheDocument();
    expect(screen.getByTestId("quiz-timer-display")).toHaveTextContent("Q Timer 00:15");

    // Expire Q2 -> land on Q3
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(screen.getByText(/Question 3 of 3/i)).toBeInTheDocument();

    // Expire Q3 -> auto-submit to results page
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(screen.getByText(/Quiz Diagnostics Report/i)).toBeInTheDocument();
    expect(screen.getByText(/Auto-Submitted \(Time Up\)/i)).toBeInTheDocument();
  });

  it("clears validation alert immediately when user edits the source input", async () => {
    renderQuizzesApp("/quizzes");

    fireEvent.click(screen.getByRole("button", { name: /Generate & Launch Exam/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/at least 2 characters/i);

    fireEvent.change(screen.getByPlaceholderText(/Enter topic or syllabus chapter/i), {
      target: { value: "JavaScript Promises" },
    });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("accepts a valid PDF file upload in PDF tab, auto-fills title, and surfaces errors for non-PDF files", async () => {
    renderQuizzesApp("/quizzes");

    fireEvent.click(screen.getByRole("tab", { name: /^PDF$/i }));
    const fileInput = screen.getByLabelText(/Select PDF file/i);

    // Invalid file should show explicit validation error inside PdfDropzone
    const badFile = new File(["plain text"], "notes.txt", { type: "text/plain" });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/Only PDF files are supported/i);

    // Valid PDF file should be accepted, displayed, and auto-fill the quiz title
    const validPdf = new File(["%PDF-1.4 lecture slides"], "Organic_Ch7.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(fileInput, { target: { files: [validPdf] } });

    expect(await screen.findByText("Organic_Ch7.pdf")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(/Custom quiz title \(optional/i)
    ).toHaveValue("Organic_Ch7");
  });
});
