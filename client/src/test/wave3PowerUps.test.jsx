import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  parseSlashCommand,
  extractAtMentions,
  getAutocompleteContext,
  applyTutorCommandPrefix,
} from "../lib/tutorCommands.js";
import {
  cleanSpeechText,
  getSpeechCapabilities,
  getUnsupportedSpeechMessage,
} from "../lib/voiceTutor.js";
import {
  computeMasteryStats,
  buildModeSchedule,
  buildKnowledgeCheckQuestions,
  scoreKnowledgeCheck,
} from "../lib/studyPlanModes.js";
import TutorControlsBar from "../components/rag/TutorControlsBar.jsx";
import SlashAtAutocomplete from "../components/rag/SlashAtAutocomplete.jsx";
import VoiceTutorControls from "../components/rag/VoiceTutorControls.jsx";
import EssayGraderPanel from "../components/studio/EssayGraderPanel.jsx";
import AiMemoryRulesCard from "../components/settings/AiMemoryRulesCard.jsx";
import StudyPlanModeSelector from "../components/planning/StudyPlanModeSelector.jsx";
import KnowledgeCheckModal from "../components/planning/KnowledgeCheckModal.jsx";

describe("Wave 3 Power-Ups: Tutor Personas, Voice, Essay Grader, AI Memory & Study Plan Modes", () => {
  it("parses /slash commands, @doc mentions, autocomplete context, and tutor command prefixes", () => {
    expect(parseSlashCommand("/quiz mitosis phases")).toEqual({
      command: "/quiz",
      rest: "mitosis phases",
    });
    expect(parseSlashCommand("plain question")).toEqual({
      command: null,
      rest: "plain question",
    });

    expect(extractAtMentions("Compare @Lecture_1 and @Organic_Chem")).toEqual([
      "Lecture_1",
      "Organic_Chem",
    ]);

    const slashAuto = getAutocompleteContext("/sum", []);
    expect(slashAuto.mode).toBe("slash");
    expect(slashAuto.items.some((i) => i.command === "/summarize")).toBe(true);

    const atAuto = getAutocompleteContext("Check @Bio", [{ id: "1", title: "Biology Notes" }]);
    expect(atAuto.mode).toBe("at");
    expect(atAuto.items[0].title).toBe("Biology Notes");

    expect(
      applyTutorCommandPrefix({
        query: "Explain SN2",
        persona: "professor",
        guidedMode: true,
      })
    ).toBe("[Persona: professor] [Socratic Guided Mode] Explain SN2");
  });

  it("cleans speech text and reports browser voice capabilities safely", () => {
    expect(cleanSpeechText("ATP hydrolysis [p. 4] **releases** energy.")).toBe(
      "ATP hydrolysis releases energy."
    );
    const caps = getSpeechCapabilities();
    expect(typeof caps.recognition).toBe("boolean");
    expect(typeof caps.synthesis).toBe("boolean");
    expect(getUnsupportedSpeechMessage("recognition")).toMatch(/Web Speech API/i);
    expect(getUnsupportedSpeechMessage("synthesis")).toMatch(/playback/i);
  });

  it("computes mastery stats, builds mode schedules, and scores 3-min knowledge checks", () => {
    const stats = computeMasteryStats({ Graphs: 90, DP: 45, Trees: 70 }, []);
    expect(stats.overallMastery).toBe(68);
    expect(stats.masteredCount).toBe(1);
    expect(stats.weakTopics[0].topic).toBe("DP");

    const cram = buildModeSchedule({
      topics: ["Sorting", "Graphs"],
      daysRemaining: 3,
      baseHoursPerDay: 2,
      mode: "cram",
    });
    expect(cram).toHaveLength(3);
    expect(cram[0].allocatedHours).toBe(2.7);
    expect(cram[0].topics.length).toBeGreaterThanOrEqual(2);

    const qs = buildKnowledgeCheckQuestions([{ id: "t1", title: "Dynamic Programming" }], []);
    expect(qs.length).toBeGreaterThanOrEqual(1);
    const result = scoreKnowledgeCheck(qs, { [qs[0].id]: "unsure" });
    expect(result.masteryPct).toBe(25);
    expect(result.recommendedMode).toBe("cram");
  });

  it("renders TutorControlsBar, SlashAtAutocomplete, and VoiceTutorControls interactively", () => {
    const onPersonaChange = vi.fn();
    const onToggleGuidedMode = vi.fn();
    const onInsertSlashCommand = vi.fn();
    const onSelect = vi.fn();
    const onToggleAutoSpeak = vi.fn();

    render(
      <div>
        <TutorControlsBar
          persona="mentor"
          onPersonaChange={onPersonaChange}
          guidedMode={false}
          onToggleGuidedMode={onToggleGuidedMode}
          onInsertSlashCommand={onInsertSlashCommand}
        />
        <SlashAtAutocomplete value="/qu" docs={[]} onSelect={onSelect} />
        <VoiceTutorControls
          onTranscript={vi.fn()}
          autoSpeak={false}
          onToggleAutoSpeak={onToggleAutoSpeak}
        />
      </div>
    );

    fireEvent.click(screen.getByText(/Socratic Guided: OFF/i));
    expect(onToggleGuidedMode).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText("Strict Professor"));
    expect(onPersonaChange).toHaveBeenCalledWith("professor");

    fireEvent.click(screen.getByText("Quick Quiz"));
    expect(onSelect).toHaveBeenCalledWith("/quiz ");

    fireEvent.click(screen.getByRole("button", { name: /Start voice dictation/i }));
    expect(screen.getByText(/Web Speech API/i)).toBeInTheDocument();
  });

  it("grades essays in EssayGraderPanel using local heuristic fallback when offline", async () => {
    render(<EssayGraderPanel />);
    const textarea = screen.getByPlaceholderText(/Paste your essay draft here/i);
    fireEvent.change(textarea, {
      target: {
        value:
          "Spaced repetition improves retention because active retrieval strengthens synaptic pathways. Furthermore, testing oneself on key concepts highlights weak areas before an exam. Therefore, students who combine flashcards with practice quizzes achieve higher long-term recall than passive rereaders.",
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Grade Essay$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Overall Rubric Score/i)).toBeInTheDocument();
    });
  });

  it("manages AI memory items and custom rules in AiMemoryRulesCard", async () => {
    render(<AiMemoryRulesCard />);
    const memInput = screen.getByPlaceholderText(/Add a persistent fact/i);
    fireEvent.change(memInput, { target: { value: "Prefer concise bullet answers" } });
    fireEvent.click(screen.getByRole("button", { name: /Add Memory/i }));
    expect(screen.getByText("Prefer concise bullet answers")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Save AI Preferences/i }));
    await waitFor(() => {
      expect(screen.getByText(/Saved/i)).toBeInTheDocument();
    });
  });

  it("switches StudyPlanModeSelector modes and completes KnowledgeCheckModal", () => {
    const onSelectMode = vi.fn();
    const onOpenKnowledgeCheck = vi.fn();
    const onComplete = vi.fn();

    render(
      <div>
        <StudyPlanModeSelector
          mode="standard"
          onSelectMode={onSelectMode}
          topicMastery={{ "Binary Trees": 85 }}
          tasks={[{ id: "1", title: "Binary Trees", done: true }]}
          onOpenKnowledgeCheck={onOpenKnowledgeCheck}
        />
        <KnowledgeCheckModal
          open={true}
          onClose={vi.fn()}
          tasks={[{ id: "1", title: "Binary Trees", done: false }]}
          decks={[]}
          onComplete={onComplete}
        />
      </div>
    );

    fireEvent.click(screen.getByText("Cram Mode"));
    expect(onSelectMode).toHaveBeenCalledWith("cram");

    fireEvent.click(screen.getByRole("button", { name: /3-Min Knowledge Check/i }));
    expect(onOpenKnowledgeCheck).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Know It \(100%\)/i }));
    fireEvent.click(screen.getByRole("button", { name: /Calculate Mastery %/i }));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0][0].masteryPct).toBe(100);
  });
});
