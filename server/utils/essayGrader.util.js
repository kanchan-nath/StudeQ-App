/**
 * Wave 3B: AI Essay Grader Utility (5 Rubric Criteria summing to 100)
 * Deterministic heuristic fallback ensures reliable grading even offline/in tests.
 */

export const RUBRIC_CRITERIA = [
    { key: "thesis", label: "Thesis & Argument", maxScore: 25 },
    { key: "evidence", label: "Evidence & Analysis", maxScore: 25 },
    { key: "structure", label: "Structure & Flow", maxScore: 20 },
    { key: "clarity", label: "Clarity & Academic Style", maxScore: 15 },
    { key: "grammar", label: "Grammar & Mechanics", maxScore: 15 },
]

export const countWords = (text = "") => {
    const clean = String(text || "").trim()
    if (!clean) return 0
    return clean.split(/\s+/).filter(Boolean).length
}

export const scoreToLetterGrade = (score = 0) => {
    const n = Number(score || 0)
    if (n >= 93) return "A"
    if (n >= 90) return "A-"
    if (n >= 87) return "B+"
    if (n >= 83) return "B"
    if (n >= 80) return "B-"
    if (n >= 77) return "C+"
    if (n >= 73) return "C"
    if (n >= 70) return "C-"
    if (n >= 60) return "D"
    return "F"
}

export const heuristicGradeEssay = ({ essayText = "", prompt = "", rubricNotes = "" } = {}) => {
    const clean = String(essayText || "").trim()
    const wordCount = countWords(clean)
    const paragraphs = clean
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
    const sentences = clean
        .split(/[.!?]+/)
        .map((s) => s.trim())
        .filter(Boolean)

    const hasThesisCue = /\b(argue|demonstrate|thesis|contend|therefore|because|proves|examines|although)\b/i.test(clean)
    const hasEvidenceCue = /\b(for example|study|data|evidence|according to|percent|%|\d{4}|research|shows that|suggests)\b/i.test(clean)
    const hasTransitions = /\b(however|furthermore|moreover|consequently|in contrast|additionally|finally|in conclusion)\b/i.test(clean)
    const avgSentenceLen = sentences.length ? wordCount / sentences.length : 0

    const lengthFactor = Math.min(1, wordCount / 250)

    const thesisScore = Math.min(
        25,
        Math.max(8, Math.round((hasThesisCue ? 18 : 13) + lengthFactor * 6))
    )
    const evidenceScore = Math.min(
        25,
        Math.max(8, Math.round((hasEvidenceCue ? 18 : 12) + lengthFactor * 6))
    )
    const structureScore = Math.min(
        20,
        Math.max(7, Math.round((paragraphs.length >= 3 ? 15 : paragraphs.length === 2 ? 12 : 9) + (hasTransitions ? 4 : 1)))
    )
    const clarityScore = Math.min(
        15,
        Math.max(6, Math.round(avgSentenceLen >= 10 && avgSentenceLen <= 26 ? 13 : 10))
    )
    const grammarScore = Math.min(
        15,
        Math.max(7, Math.round(sentences.length >= 3 ? 13 : 10))
    )

    const criteria = [
        {
            key: "thesis",
            label: "Thesis & Argument",
            score: thesisScore,
            maxScore: 25,
            feedback: hasThesisCue
                ? "Clear argumentative stance detected; sharpen the claim in the opening paragraph for maximum precision."
                : "State an explicit thesis claim in the opening paragraph that directly answers the prompt.",
        },
        {
            key: "evidence",
            label: "Evidence & Analysis",
            score: evidenceScore,
            maxScore: 25,
            feedback: hasEvidenceCue
                ? "Includes supporting examples or evidence; connect each piece explicitly back to your central thesis."
                : "Add concrete citations, data points, or textual examples to substantiate key claims.",
        },
        {
            key: "structure",
            label: "Structure & Flow",
            score: structureScore,
            maxScore: 20,
            feedback:
                paragraphs.length >= 3
                    ? `Well-segmented into ${paragraphs.length} paragraphs${hasTransitions ? " with cohesive transitions." : "; add stronger transition phrases between body paragraphs."}`
                    : "Organize into distinct introduction, body, and conclusion paragraphs to improve readability.",
        },
        {
            key: "clarity",
            label: "Clarity & Academic Style",
            score: clarityScore,
            maxScore: 15,
            feedback:
                avgSentenceLen >= 10 && avgSentenceLen <= 26
                    ? "Balanced sentence length and readable academic register."
                    : "Vary sentence length and trim wordy clauses for sharper academic clarity.",
        },
        {
            key: "grammar",
            label: "Grammar & Mechanics",
            score: grammarScore,
            maxScore: 15,
            feedback: "Generally clean mechanics; proofread punctuation and verb tense consistency before final submission.",
        },
    ]

    const totalScore = criteria.reduce((s, c) => s + c.score, 0)
    const letterGrade = scoreToLetterGrade(totalScore)

    const strengths = []
    if (hasThesisCue) strengths.push("Presents an identifiable central claim.")
    if (hasEvidenceCue) strengths.push("Integrates supporting evidence or concrete examples.")
    if (paragraphs.length >= 3) strengths.push("Uses clear multi-paragraph organization.")
    if (strengths.length === 0) strengths.push("Addresses the core subject matter directly.")

    const improvements = []
    if (!hasThesisCue) improvements.push("Add a direct, debatable thesis statement at the end of the introduction.")
    if (!hasEvidenceCue) improvements.push("Support major claims with specific citations, quotes, or empirical data.")
    if (!hasTransitions) improvements.push("Use transition markers (e.g., However, Furthermore, Consequently) to connect ideas.")
    if (wordCount < 150) improvements.push("Expand body analysis to develop counterarguments and deeper reasoning.")
    if (rubricNotes) improvements.push(`Double-check custom rubric focus: ${String(rubricNotes).slice(0, 120)}.`)

    return {
        totalScore,
        maxScore: 100,
        letterGrade,
        wordCount,
        paragraphCount: paragraphs.length,
        prompt: String(prompt || "").trim(),
        criteria,
        strengths,
        improvements,
        summary: `Scored ${totalScore}/100 (${letterGrade}) across ${wordCount} words and ${paragraphs.length} paragraph(s).`,
        gradedBy: "heuristic",
    }
}

export const gradeEssayWithFallback = async ({ essayText = "", prompt = "", rubricNotes = "", llm = null } = {}) => {
    const clean = String(essayText || "").trim()
    const words = countWords(clean)
    if (words < 15) {
        const err = new Error("Essay must contain at least 15 words for meaningful rubric grading.")
        err.statusCode = 400
        throw err
    }

    if (llm && typeof llm.complete === "function") {
        try {
            const res = await llm.complete({
                systemPrompt: `You are an Academic Essay Grader. Grade the student essay strictly on 5 rubric criteria summing to 100:
1. Thesis & Argument (max 25)
2. Evidence & Analysis (max 25)
3. Structure & Flow (max 20)
4. Clarity & Academic Style (max 15)
5. Grammar & Mechanics (max 15)
Return ONLY valid JSON: { "criteria": [{ "key", "label", "score", "maxScore", "feedback" }], "strengths": [], "improvements": [], "summary": "" }`,
                untrustedContext: clean.slice(0, 12000),
                userPrompt: `Prompt: ${prompt || "General academic essay"}\nRubric Notes: ${rubricNotes || "Standard university rubric"}`,
                maxTokens: 900,
                expectJson: true,
            })
            const data = res?.data
            if (Array.isArray(data?.criteria) && data.criteria.length === 5) {
                const totalScore = Math.max(
                    0,
                    Math.min(100, data.criteria.reduce((s, c) => s + Number(c.score || 0), 0))
                )
                return {
                    totalScore,
                    maxScore: 100,
                    letterGrade: scoreToLetterGrade(totalScore),
                    wordCount: words,
                    paragraphCount: clean.split(/\n{2,}/).filter(Boolean).length,
                    prompt: String(prompt || "").trim(),
                    criteria: data.criteria,
                    strengths: Array.isArray(data.strengths) ? data.strengths : [],
                    improvements: Array.isArray(data.improvements) ? data.improvements : [],
                    summary: data.summary || `Scored ${totalScore}/100 (${scoreToLetterGrade(totalScore)}).`,
                    gradedBy: "llm",
                }
            }
        } catch {
            // Fall through cleanly to deterministic heuristic grader
        }
    }

    return heuristicGradeEssay({ essayText: clean, prompt, rubricNotes })
}
