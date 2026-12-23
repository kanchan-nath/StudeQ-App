import test from "node:test"
import assert from "node:assert/strict"
import { generateSlideDeckFromText, exportSlideDeckHtml, escapeHtml } from "../utils/slideDeck.util.js"
import { validateAndRedeemPromoCode } from "../utils/promoCode.util.js"

test("Wave 4B: Slide Deck generator produces structured slides and XSS-safe printable HTML", () => {
    assert.equal(escapeHtml("<script>alert('x')</script>"), "&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;")

    const deck = generateSlideDeckFromText({
        title: "Cellular Respiration <script>bad()</script>",
        sourceText:
            "Glycolysis splits glucose into two pyruvate molecules in the cytosol. The Krebs cycle oxidizes acetyl-CoA in the mitochondrial matrix. Oxidative phosphorylation drives ATP synthase via the proton gradient.",
        slideCount: 5,
        language: "en",
    })

    assert.equal(deck.slides.length, 5)
    assert.equal(deck.slides[0].type, "cover")
    assert.equal(deck.slides[4].type, "summary")

    const html = exportSlideDeckHtml(deck)
    assert.ok(html.includes("@media print"))
    assert.ok(html.includes("#fbfaf6"))
    assert.ok(!html.includes("<script>bad()</script>"))
    assert.ok(html.includes("&lt;script&gt;bad()&lt;/script&gt;"))
})

test("Wave 4C: Promo code engine validates case-insensitive codes and blocks duplicates", () => {
    const ok = validateAndRedeemPromoCode({ code: "  studeq50 ", redeemedCodes: [] })
    assert.equal(ok.valid, true)
    assert.equal(ok.bonusCredits, 50)
    assert.equal(ok.code, "STUDEQ50")

    const dup = validateAndRedeemPromoCode({ code: "STUDEQ50", redeemedCodes: ["STUDEQ50"] })
    assert.equal(dup.valid, false)
    assert.match(dup.error, /already been redeemed/i)

    const invalid = validateAndRedeemPromoCode({ code: "NOPE999", redeemedCodes: [] })
    assert.equal(invalid.valid, false)
    assert.match(invalid.error, /invalid/i)
})
