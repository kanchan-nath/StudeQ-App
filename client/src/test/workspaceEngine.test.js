import { describe, it, expect } from "vitest";
import {
  FSRS_RATINGS,
  scheduleFsrsCard,
  scoreQuizSubmission,
  calculateExamReadiness,
  generateExamDayPlan,
  generateIcsCalendar,
  transformToBionicReading,
  parseClozeDeletions,
  filterUnifiedSearch,
  calculatePlanCheckout,
  formatTimerSeconds,
} from "../lib/workspaceEngine.js";

describe("Unit & Logic Suite: StudeQ Workspace Engine", () => {
  describe("FSRS Spaced Repetition Scheduler", () => {
    const baseNow = new Date("2026-12-02T10:00:00Z");

    it("progresses interval on Good across rep counts (0 -> 1 -> 4 -> multiplied)", () => {
      const c0 = { id: "c1", intervalDays: 0, easeFactor: 2.5, reps: 0, lapses: 0 };
      const c1 = scheduleFsrsCard(c0, FSRS_RATINGS.GOOD, baseNow);
      expect(c1.intervalDays).toBe(1);
      expect(c1.reps).toBe(1);

      const c2 = scheduleFsrsCard(c1, FSRS_RATINGS.GOOD, baseNow);
      expect(c2.intervalDays).toBe(4);
      expect(c2.reps).toBe(2);

      const c3 = scheduleFsrsCard(c2, FSRS_RATINGS.GOOD, baseNow);
      expect(c3.intervalDays).toBe(10);
    });

    it("resets reps, increments lapses, and lowers ease on Again without breaching floor 1.3", () => {
      const hardCard = { id: "c2", intervalDays: 8, easeFactor: 1.35, reps: 4, lapses: 1 };
      const lapsed = scheduleFsrsCard(hardCard, FSRS_RATINGS.AGAIN, baseNow);
      expect(lapsed.intervalDays).toBe(0);
      expect(lapsed.reps).toBe(0);
      expect(lapsed.lapses).toBe(2);
      expect(lapsed.easeFactor).toBe(1.3);
      expect(new Date(lapsed.dueAt).getTime()).toBe(baseNow.getTime() + 10 * 60 * 1000);
    });

    it("caps ease factor at 3.5 on Easy and rejects invalid ratings", () => {
      const maxCard = { id: "c3", intervalDays: 5, easeFactor: 3.45, reps: 2, lapses: 0 };
      const boosted = scheduleFsrsCard(maxCard, FSRS_RATINGS.EASY, baseNow);
      expect(boosted.easeFactor).toBe(3.5);
      expect(() => scheduleFsrsCard(maxCard, "invalid_grade")).toThrow(/Unsupported FSRS rating/);
    });
  });

  describe("Quiz Scoring & Weakness Remediation", () => {
    const sampleQuestions = [
      { id: "q1", topic: "SN2 Kinetics", correctOption: 1, bloomLevel: "Apply" },
      { id: "q2", topic: "SN2 Kinetics", correctOption: 0, bloomLevel: "Apply" },
      { id: "q3", topic: "Solvent Effects", correctOption: 2, bloomLevel: "Analyze" },
    ];

    it("handles empty question lists safely", () => {
      const empty = scoreQuizSubmission([], {});
      expect(empty).toMatchObject({ totalQuestions: 0, percentage: 0, passed: false });
    });

    it("detects weak topics below 70% threshold and collects missed IDs", () => {
      const result = scoreQuizSubmission(sampleQuestions, { q1: 1, q2: 2, q3: 0 });
      expect(result.correctCount).toBe(1);
      expect(result.percentage).toBe(33);
      expect(result.passed).toBe(false);
      expect(result.missedQuestionIds).toEqual(["q2", "q3"]);
      expect(result.weakTopics.map((w) => w.topic)).toEqual(["Solvent Effects", "SN2 Kinetics"]);
    });
  });

  describe("Exam Readiness, Day Planning & ICS Export", () => {
    it("weights task completion and applies tight-deadline buffer penalty", () => {
      const tasks = [
        { done: true, weight: 2 },
        { done: false, weight: 8 },
      ];
      expect(calculateExamReadiness(tasks, 10)).toBe(20);
      expect(calculateExamReadiness(tasks, 2)).toBe(12); // clamped min 12 after -10 penalty
    });

    it("distributes syllabus topics across study days with a mock exam day", () => {
      const plan = generateExamDayPlan(["SN1", "SN2", "E1", "E2"], 4, 3);
      expect(plan).toHaveLength(4);
      expect(plan[3].focusMode).toContain("Mock");
      expect(plan.flatMap((d) => d.topics)).toEqual(expect.arrayContaining(["SN1", "SN2", "E1", "E2"]));
    });

    it("escapes special characters cleanly in RFC 5545 ICS calendar export", () => {
      const ics = generateIcsCalendar([
        {
          id: "ev-1",
          title: "Orgo Review, Ch.7; Part 1",
          course: "Chemistry",
          startIso: "2026-12-10T09:00:00Z",
          location: "Room 2, Building A",
        },
        { id: "bad-ev" }, // skipped safely
      ]);
      expect(ics).toContain("BEGIN:VCALENDAR");
      expect(ics).toContain("SUMMARY:Orgo Review\\, Ch.7\\; Part 1 (Chemistry)");
      expect(ics).toContain("LOCATION:Room 2\\, Building A");
      expect(ics).toContain("END:VCALENDAR");
    });
  });

  describe("Bionic Reading, Cloze Parsing, Search & Checkout Math", () => {
    it("splits prose words into balanced fixation prefixes", () => {
      const tokens = transformToBionicReading("Nucleophile attacks backside");
      expect(tokens).toEqual([
        { lead: "Nucle", tail: "ophile" },
        { lead: "atta", tail: "cks" },
        { lead: "back", tail: "side" },
      ]);
    });

    it("parses multiple [[cloze]] targets cleanly", () => {
      const parsed = parseClozeDeletions("Rate = [[k]][Substrate][[Nucleophile]].");
      expect(parsed.maskedText).toBe("Rate = [...][Substrate][...].");
      expect(parsed.clozes).toEqual(["k", "Nucleophile"]);
    });

    it("filters unified workspace items respecting active course filter", () => {
      const data = {
        notes: [
          { id: "n1", title: "SN2 Kinetics", course: "Organic Chemistry II" },
          { id: "n2", title: "Mitosis Checkpoints", course: "Cell Biology" },
        ],
        decks: [],
        quizzes: [],
        ragDocs: [],
        assignments: [],
      };
      expect(filterUnifiedSearch("kinetics", data, "All Courses")).toHaveLength(1);
      expect(filterUnifiedSearch("mitosis", data, "Organic Chemistry II")).toHaveLength(0);
    });

    it("calculates yearly 20% savings and stacks SCHOLAR20 coupon in INR & USD", () => {
      const inr = calculatePlanCheckout({
        planId: "pro",
        interval: "yearly",
        currency: "INR",
        couponCode: "scholar20",
      });
      expect(inr.symbol).toBe("₹");
      expect(inr.effectiveMonthly).toBe(319);
      expect(inr.couponApplied).toBe(true);
      expect(inr.totalDue).toBe(Math.round(319 * 12 * 0.8));

      const usd = calculatePlanCheckout({ planId: "pro", interval: "monthly", currency: "USD" });
      expect(usd.symbol).toBe("$");
      expect(usd.totalDue).toBe(9);
      expect(formatTimerSeconds(1500)).toBe("25:00");
    });
  });
});
