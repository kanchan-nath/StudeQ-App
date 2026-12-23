import test from "node:test"
import assert from "node:assert/strict"
import {
    parseSlashCommand,
    extractAtMentions,
    buildTutorSystemDirective,
} from "../utils/tutorPrompt.util.js"
import {
    countWords,
    scoreToLetterGrade,
    heuristicGradeEssay,
    gradeEssayWithFallback,
} from "../utils/essayGrader.util.js"

test("Wave 3A: parseSlashCommand, extractAtMentions, and buildTutorSystemDirective", () => {
    const parsed = parseSlashCommand("/quiz Focus on glycolysis @BioNotes and @ChemCh4")
    assert.equal(parsed.command, "/quiz")
    assert.ok(parsed.rest.includes("glycolysis"))

    const mentions = extractAtMentions("Compare @BioNotes with @ChemCh4 and @BioNotes")
    assert.deepEqual(mentions, ["BioNotes", "ChemCh4"])

    const directive = buildTutorSystemDirective({
        persona: "professor",
        guidedMode: true,
        slashCommand: "/eli5",
        memoryItems: ["Prefers concise bullet points", "Preparing for MCAT"],
        customRules: "Always include an exam trap warning.",
        language: "es",
        mentionedDocTitles: ["BioNotes"],
    })
    assert.ok(directive.includes("Strict Professor"))
    assert.ok(directive.includes("Guided Socratic Mode ON"))
    assert.ok(directive.includes("Command /eli5"))
    assert.ok(directive.includes("Preparing for MCAT"))
    assert.ok(directive.includes("exam trap warning"))
    assert.ok(directive.includes("Spanish"))
})

test("Wave 3B: Essay grader evaluates 5 rubric criteria summing to 100 and rejects short essays", async () => {
    assert.equal(countWords("One two three"), 3)
    assert.equal(scoreToLetterGrade(94), "A")
    assert.equal(scoreToLetterGrade(84), "B")

    const sampleEssay = `This essay argues that spaced repetition dramatically improves long-term academic retention because memory traces decay exponentially without active retrieval.

For example, cognitive psychology research from 2024 demonstrates that students using FSRS active recall retain over 85% of complex biochemical pathways compared to passive rereading. Furthermore, interleaving problem types strengthens transfer across novel exam questions.

In conclusion, combining active recall with structured study schedules produces measurable gains in exam readiness and conceptual mastery.`

    const graded = heuristicGradeEssay({ essayText: sampleEssay, prompt: "Evaluate spaced repetition." })
    assert.equal(graded.criteria.length, 5)
    const maxSum = graded.criteria.reduce((s, c) => s + c.maxScore, 0)
    assert.equal(maxSum, 100)
    assert.equal(
        graded.totalScore,
        graded.criteria.reduce((s, c) => s + c.score, 0)
    )
    assert.ok(graded.totalScore >= 60 && graded.totalScore <= 100)
    assert.ok(graded.strengths.length > 0)

    await assert.rejects(() => gradeEssayWithFallback({ essayText: "Too short." }), /at least 15 words/i)
})
