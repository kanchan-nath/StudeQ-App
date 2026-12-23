/**
 * Wave 4C: Access & Promo Code Redemption Engine
 */

export const PROMO_CATALOG = {
    STUDEQ50: {
        code: "STUDEQ50",
        bonusCredits: 50,
        label: "Scholar Launch Bonus",
        description: "+50 bonus AI study credits",
    },
    CAMPUS2026: {
        code: "CAMPUS2026",
        bonusCredits: 100,
        label: "Campus Ambassador Perk",
        description: "+100 bonus AI study credits",
    },
    WELCOME25: {
        code: "WELCOME25",
        bonusCredits: 25,
        label: "New Scholar Welcome",
        description: "+25 bonus AI study credits",
    },
}

export function validateAndRedeemPromoCode({ code = "", redeemedCodes = [] } = {}) {
    const normalized = String(code || "").trim().toUpperCase()
    if (!normalized) {
        return { valid: false, error: "Please enter an access or promo code." }
    }
    const entry = PROMO_CATALOG[normalized]
    if (!entry) {
        return { valid: false, error: `Code "${normalized}" is invalid or expired.` }
    }
    const alreadyUsed = (redeemedCodes || []).some(
        (c) => String(c || "").trim().toUpperCase() === normalized
    )
    if (alreadyUsed) {
        return { valid: false, error: `Code "${normalized}" has already been redeemed on your account.` }
    }
    return {
        valid: true,
        code: entry.code,
        bonusCredits: entry.bonusCredits,
        label: entry.label,
        message: `Redeemed ${entry.code}: ${entry.description}!`,
    }
}
