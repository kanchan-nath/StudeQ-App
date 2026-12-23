/**
 * Wave 3A: AI Tutor Personas, Socratic Guided Mode, /slash Commands, @mentions,
 * and Persistent User Memory + Custom Rules Prompt Builder.
 */

export const TUTOR_PERSONAS = {
    mentor: {
        id: "mentor",
        label: "Warm Mentor",
        directive:
            "Respond as a supportive academic mentor: clear explanations, encouraging tone, and actionable next steps.",
    },
    professor: {
        id: "professor",
        label: "Strict Professor",
        directive:
            "Respond as a rigorous university professor: precise terminology, formal structure, highlight edge cases and common exam traps.",
    },
    buddy: {
        id: "buddy",
        label: "Study Buddy",
        directive:
            "Respond as a sharp peer study partner: conversational, memorable analogies, quick check-in questions.",
    },
    coach: {
        id: "coach",
        label: "Exam Coach",
        directive:
            "Respond as a high-yield exam coach: bullet-first, mark-scheme phrasing, mnemonic hooks, and time-saving heuristics.",
    },
}

export const SLASH_COMMANDS = {
    "/summarize": "Produce a concise, structured summary of the referenced material with key takeaways.",
    "/quiz": "Generate 3 high-yield active-recall questions with brief rationales from the referenced material.",
    "/flashcards": "Extract 4 crisp Front/Back flashcard pairs from the referenced material.",
    "/explain": "Break down the concept step-by-step from first principles with a concrete example.",
    "/eli5": "Explain the concept in plain, intuitive language using a vivid everyday analogy.",
    "/cheatsheet": "Format a compact exam cheat sheet: definitions, formulas, and common pitfalls.",
}

export const SUPPORTED_LANGUAGES = {
    en: "English",
    es: "Spanish",
    fr: "French",
    de: "German",
    hi: "Hindi",
    pt: "Portuguese",
    ja: "Japanese",
    zh: "Chinese (Simplified)",
}

export const parseSlashCommand = (rawQuery = "") => {
    const trimmed = String(rawQuery || "").trim()
    const match = trimmed.match(/^(\/[a-z0-9_-]+)(?:\s+(.*))?$/i)
    if (!match) return { command: null, rest: trimmed }
    const cmd = match[1].toLowerCase()
    if (!SLASH_COMMANDS[cmd]) return { command: null, rest: trimmed }
    return { command: cmd, rest: String(match[2] || "").trim() }
}

export const extractAtMentions = (rawQuery = "") => {
    const matches = String(rawQuery || "").match(/@([a-zA-Z0-9_.-]{2,64})/g) || []
    return Array.from(new Set(matches.map((m) => m.slice(1))))
}

export const buildTutorSystemDirective = ({
    persona = "mentor",
    guidedMode = false,
    slashCommand = null,
    memoryItems = [],
    customRules = "",
    language = "en",
    mentionedDocTitles = [],
} = {}) => {
    const parts = []
    const p = TUTOR_PERSONAS[persona] || TUTOR_PERSONAS.mentor
    parts.push(`Persona (${p.label}): ${p.directive}`)

    if (guidedMode) {
        parts.push(
            "Guided Socratic Mode ON: Do NOT hand over the full final answer immediately. Break the problem into 1-2 short guiding hints and end with a focused check-in question so the student reasons to the answer."
        )
    }

    if (slashCommand && SLASH_COMMANDS[slashCommand]) {
        parts.push(`Command ${slashCommand}: ${SLASH_COMMANDS[slashCommand]}`)
    }

    if (Array.isArray(mentionedDocTitles) && mentionedDocTitles.length > 0) {
        parts.push(`Prioritize referenced documents: ${mentionedDocTitles.slice(0, 5).join(", ")}.`)
    }

    const cleanMemory = (Array.isArray(memoryItems) ? memoryItems : [])
        .map((m) => String(m || "").trim())
        .filter(Boolean)
        .slice(0, 12)
    if (cleanMemory.length > 0) {
        parts.push(`Student Memory Context:\n- ${cleanMemory.join("\n- ")}`)
    }

    const cleanRules = String(customRules || "").trim().slice(0, 1000)
    if (cleanRules) {
        parts.push(`Student Custom AI Rules: ${cleanRules}`)
    }

    const langName = SUPPORTED_LANGUAGES[language] || SUPPORTED_LANGUAGES.en
    if (language && language !== "en") {
        parts.push(`Output Language: Respond strictly in ${langName} (preserve technical terms or formulas where helpful).`)
    }

    return parts.join("\n\n")
}
