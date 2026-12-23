/**
 * Wave 4B: AI Slide Deck Generator & Standalone Printable HTML Exporter
 * Strict Academic Violet Light Theme (#fbfaf6, #ffffff, #7c3aed, #1c1926, #e9e4d9)
 */

export function escapeHtml(str = "") {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;")
}

export function generateSlideDeckFromText({
    title = "Study Presentation",
    sourceText = "",
    slideCount = 6,
    language = "en",
} = {}) {
    const cleanTitle = String(title || "Study Presentation").trim()
    const clampedCount = Math.max(3, Math.min(12, Number(slideCount) || 6))
    const raw = String(sourceText || "").trim()

    const sentences = raw
        .split(/(?<=[.!?])\s+|\n+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 12)

    const slides = [
        {
            index: 1,
            type: "cover",
            title: cleanTitle,
            bullets: [
                "Structured exam-ready visual synthesis",
                `Language: ${String(language || "en").toUpperCase()}`,
                `${clampedCount} focused slides with speaker notes`,
            ],
            callout: "StudeQ Slide Studio",
            speakerNotes: `Introduce "${cleanTitle}" and frame the key exam outcomes covered in this deck.`,
        },
    ]

    const bodySlots = Math.max(1, clampedCount - 2)
    const perSlide = Math.max(1, Math.ceil(Math.max(1, sentences.length) / bodySlots))

    for (let i = 0; i < bodySlots; i += 1) {
        const chunk = sentences.slice(i * perSlide, (i + 1) * perSlide)
        const bullets = chunk.length
            ? chunk.slice(0, 4)
            : [
                  `Core concept #${i + 1} for ${cleanTitle}`,
                  "Mechanism, definition, and exam application",
                  "Common pitfall to watch for on timed questions",
              ]
        const firstWords = bullets[0].split(/\s+/).slice(0, 6).join(" ").replace(/[:.,;!?]+$/, "")
        slides.push({
            index: i + 2,
            type: "content",
            title: chunk.length ? `${i + 1}. ${firstWords}` : `Concept Module ${i + 1}`,
            bullets,
            callout: `Key Concept ${i + 1} of ${bodySlots}`,
            speakerNotes: `Walk through ${bullets[0]} and pause to check recall before advancing.`,
        })
    }

    slides.push({
        index: slides.length + 1,
        type: "summary",
        title: "Exam Synthesis & Rapid Recall",
        bullets: [
            `Review all ${bodySlots} core modules in "${cleanTitle}"`,
            "Convert weak slides into FSRS flashcards or a 3-min knowledge check",
            "Revisit high-yield traps 24 hours before the exam",
        ],
        callout: "Next Step: Active Recall",
        speakerNotes: "Wrap up by asking learners to recall the 3 highest-yield takeaways without looking.",
    })

    return {
        title: cleanTitle,
        language: String(language || "en"),
        theme: "Academic Violet Light",
        slideCount: slides.length,
        generatedAt: new Date().toISOString(),
        slides,
    }
}

export function exportSlideDeckHtml(deck = {}) {
    const title = escapeHtml(deck.title || "StudeQ Slide Deck")
    const slides = Array.isArray(deck.slides) ? deck.slides : []

    const slidesHtml = slides
        .map((s) => {
            const bulletsHtml = (s.bullets || [])
                .map((b) => `<li>${escapeHtml(b)}</li>`)
                .join("\n          ")
            return `    <section class="slide ${s.type === "cover" ? "slide-cover" : ""}">
      <div class="slide-meta">
        <span class="badge">${escapeHtml(s.callout || `Slide ${s.index}`)}</span>
        <span class="num">${escapeHtml(String(s.index || ""))} / ${escapeHtml(String(slides.length))}</span>
      </div>
      <h2>${escapeHtml(s.title || "")}</h2>
      <ul>
          ${bulletsHtml}
      </ul>
      ${s.speakerNotes ? `<p class="notes"><strong>Speaker Notes:</strong> ${escapeHtml(s.speakerNotes)}</p>` : ""}
    </section>`
        })
        .join("\n")

    return `<!doctype html>
<html lang="${escapeHtml(deck.language || "en")}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title} — StudeQ Slides</title>
  <style>
    body { margin: 0; padding: 24px; background: #fbfaf6; color: #1c1926; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    .deck { max-width: 900px; margin: 0 auto; display: flex; flex-direction: column; gap: 24px; }
    .slide { background: #ffffff; border: 1px solid #e9e4d9; border-radius: 18px; padding: 36px 40px; box-shadow: 0 2px 12px rgba(28,25,38,0.05); }
    .slide-cover { border-color: #d9ccf8; background: linear-gradient(135deg, #ffffff 0%, #efe9fd 100%); }
    .slide-meta { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; font-size: 12px; color: #686274; }
    .badge { background: #efe9fd; color: #5b21b6; padding: 4px 10px; border-radius: 999px; font-weight: 600; }
    .num { font-family: ui-monospace, monospace; }
    h2 { margin: 0 0 18px; font-size: 28px; color: #1c1926; }
    ul { margin: 0; padding-left: 22px; line-height: 1.7; font-size: 16px; color: #3e3a47; }
    li { margin-bottom: 8px; }
    .notes { margin-top: 22px; padding-top: 14px; border-top: 1px solid #e9e4d9; font-size: 13px; color: #686274; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .slide { page-break-after: always; break-after: page; box-shadow: none; }
    }
  </style>
</head>
<body>
  <main class="deck">
${slidesHtml}
  </main>
</body>
</html>`
}
