/**
 * StudeQ Branded Email Template Library — Academic Violet Studio Theme
 * Colors synchronized with StudeQ Brand Logo System:
 *   Warm Paper BG:     #fbfaf6
 *   Surface Card:      #ffffff
 *   Hairline Border:   #e9e4d9
 *   Primary Violet:    #7c3aed
 *   Deep Violet:       #5b21b6
 *   Soft Lavender:     #efe9fd
 *   Scholar Gold:      #fde047
 *   Academic Ink:      #1c1926
 *   Muted Slate:       #575366
 */

export const BRAND_TOKENS = Object.freeze({
    paperBg: "#fbfaf6",
    cardBg: "#ffffff",
    border: "#e9e4d9",
    primary: "#7c3aed",
    primaryDark: "#5b21b6",
    lavender: "#efe9fd",
    gold: "#fde047",
    ink: "#1c1926",
    muted: "#575366",
    dangerBg: "#fef2f2",
    dangerBorder: "#fecaca",
    dangerText: "#991b1b",
    successBg: "#ecfdf5",
    successBorder: "#a7f3d0",
    successText: "#065f46",
    warnBg: "#fffbeb",
    warnBorder: "#fde68a",
    warnText: "#92400e",
})

export const EMAIL_CATEGORIES = Object.freeze({
    SECURITY: "security",
    BILLING: "billing",
    REFERRAL: "referral",
    STUDY: "study",
    MARKETING: "marketing",
    PRODUCT: "product",
})

export const EMAIL_TEMPLATE_CATALOG = Object.freeze([
    { key: "welcome_offer", category: EMAIL_CATEGORIES.SECURITY, label: "Welcome & Sign-up Offer" },
    { key: "verify_email_otp", category: EMAIL_CATEGORIES.SECURITY, label: "Email Verification OTP" },
    { key: "reset_password_otp", category: EMAIL_CATEGORIES.SECURITY, label: "Password Reset OTP" },
    { key: "password_changed", category: EMAIL_CATEGORIES.SECURITY, label: "Password Changed Confirmation" },
    { key: "new_device_login", category: EMAIL_CATEGORIES.SECURITY, label: "New Device Login Alert" },
    { key: "suspicious_activity", category: EMAIL_CATEGORIES.SECURITY, label: "Suspicious Activity Alert" },
    { key: "all_devices_logged_out", category: EMAIL_CATEGORIES.SECURITY, label: "All Devices Signed Out" },
    { key: "payment_receipt", category: EMAIL_CATEGORIES.BILLING, label: "Payment Receipt & GST Invoice" },
    { key: "payment_failed", category: EMAIL_CATEGORIES.BILLING, label: "Payment Failed Notice" },
    { key: "payment_refunded", category: EMAIL_CATEGORIES.BILLING, label: "Refund / Dispute Processed" },
    { key: "credits_expiring", category: EMAIL_CATEGORIES.BILLING, label: "Credits Expiring Soon" },
    { key: "plan_expiring", category: EMAIL_CATEGORIES.BILLING, label: "Plan Renewal Reminder" },
    { key: "referral_joined", category: EMAIL_CATEGORIES.REFERRAL, label: "Referral Friend Joined" },
    { key: "referral_rewarded", category: EMAIL_CATEGORIES.REFERRAL, label: "Referral Credits Unlocked" },
    { key: "weekly_digest", category: EMAIL_CATEGORIES.STUDY, label: "Weekly Study Digest" },
    { key: "streak_at_risk", category: EMAIL_CATEGORIES.STUDY, label: "Study Streak Reminder" },
    { key: "timetable_ics", category: EMAIL_CATEGORIES.STUDY, label: "Timetable Calendar Export (.ics)" },
    { key: "study_room_invite", category: EMAIL_CATEGORIES.STUDY, label: "Study Room & Quiz Battle Invite" },
    { key: "blog_post_published", category: EMAIL_CATEGORIES.MARKETING, label: "New Blog Post Announcement" },
    { key: "feature_announcement", category: EMAIL_CATEGORIES.PRODUCT, label: "New Feature Announcement" },
])

export const escapeHtml = (value) =>
    String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;")

const getAppUrl = () => (process.env.APP_BASE_URL || process.env.CLIENT_URL || "https://studeq.onrender.com").replace(/\/$/, "")
const getLandingUrl = () => (process.env.LANDING_BASE_URL || "https://studeq.onrender.com").replace(/\/$/, "")

const renderButton = (label, href, variant = "primary") => {
    const bg = variant === "danger" ? "#dc2626" : variant === "secondary" ? BRAND_TOKENS.lavender : BRAND_TOKENS.primary
    const color = variant === "secondary" ? BRAND_TOKENS.primaryDark : "#ffffff"
    const border = variant === "secondary" ? `1px solid ${BRAND_TOKENS.primary}` : "none"
    return `
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:20px 0 8px 0;">
        <tr>
          <td style="border-radius:10px;background:${bg};border:${border};">
            <a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer"
               style="display:inline-block;padding:12px 24px;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:14px;font-weight:700;color:${color};text-decoration:none;border-radius:10px;">
              ${escapeHtml(label)}
            </a>
          </td>
        </tr>
      </table>`
}

const renderKeyValueTable = (rows = []) => {
    const cleanRows = rows.filter(([, val]) => val !== undefined && val !== null && val !== "")
    if (!cleanRows.length) return ""
    return `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
             style="margin:16px 0;background:${BRAND_TOKENS.paperBg};border:1px solid ${BRAND_TOKENS.border};border-radius:12px;border-collapse:separate;">
        ${cleanRows
            .map(
                ([label, val], idx) => `
          <tr>
            <td style="padding:10px 16px;font-size:13px;color:${BRAND_TOKENS.muted};font-weight:600;${idx > 0 ? `border-top:1px solid ${BRAND_TOKENS.border};` : ""}width:40%;">
              ${escapeHtml(label)}
            </td>
            <td style="padding:10px 16px;font-size:13px;color:${BRAND_TOKENS.ink};font-weight:600;${idx > 0 ? `border-top:1px solid ${BRAND_TOKENS.border};` : ""}text-align:right;">
              ${escapeHtml(val)}
            </td>
          </tr>`
            )
            .join("")}
      </table>`
}

const renderCallout = ({ title, body, tone = "lavender" }) => {
    const palette =
        tone === "danger"
            ? { bg: BRAND_TOKENS.dangerBg, border: BRAND_TOKENS.dangerBorder, text: BRAND_TOKENS.dangerText }
            : tone === "success"
            ? { bg: BRAND_TOKENS.successBg, border: BRAND_TOKENS.successBorder, text: BRAND_TOKENS.successText }
            : tone === "warn"
            ? { bg: BRAND_TOKENS.warnBg, border: BRAND_TOKENS.warnBorder, text: BRAND_TOKENS.warnText }
            : { bg: BRAND_TOKENS.lavender, border: "#ddd6fe", text: BRAND_TOKENS.primaryDark }

    return `
      <div style="margin:16px 0;padding:14px 16px;background:${palette.bg};border:1px solid ${palette.border};border-radius:12px;color:${palette.text};">
        ${title ? `<div style="font-size:13px;font-weight:700;margin-bottom:4px;">${escapeHtml(title)}</div>` : ""}
        <div style="font-size:13px;line-height:1.55;">${body}</div>
      </div>`
}

export const renderBrandedLayout = ({
    preheader = "",
    badge = "StudeQ",
    title,
    bodyHtml,
    footerNote = "",
    unsubscribeUrl = "",
}) => {
    const landingUrl = getLandingUrl()
    const appUrl = getAppUrl()
    const logoUrl = `${landingUrl}/icons/icon-192.png`
    const year = new Date().getFullYear()

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:${BRAND_TOKENS.paperBg};font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${BRAND_TOKENS.ink};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:${BRAND_TOKENS.paperBg};padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:${BRAND_TOKENS.cardBg};border:1px solid ${BRAND_TOKENS.border};border-radius:18px;overflow:hidden;">
          <!-- Brand Header -->
          <tr>
            <td style="background:linear-gradient(135deg,${BRAND_TOKENS.primary} 0%,${BRAND_TOKENS.primaryDark} 100%);padding:22px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <a href="${escapeHtml(appUrl)}" style="text-decoration:none;display:inline-flex;align-items:center;">
                      <img src="${escapeHtml(logoUrl)}" alt="StudeQ" width="32" height="32" style="display:inline-block;vertical-align:middle;border-radius:8px;margin-right:10px;border:0;" />
                      <span style="font-size:20px;font-weight:800;letter-spacing:-0.03em;color:#fbfaf6;vertical-align:middle;">Stude<span style="color:${BRAND_TOKENS.gold};">Q</span></span>
                    </a>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,0.16);color:#ffffff;font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;">
                      ${escapeHtml(badge)}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding:28px 28px 20px 28px;">
              <h1 style="margin:0 0 14px 0;font-size:22px;line-height:1.3;font-weight:800;color:${BRAND_TOKENS.ink};letter-spacing:-0.02em;">
                ${escapeHtml(title)}
              </h1>
              <div style="font-size:14.5px;line-height:1.65;color:#2e2a3b;">
                ${bodyHtml}
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:18px 28px 24px 28px;background-color:${BRAND_TOKENS.paperBg};border-top:1px solid ${BRAND_TOKENS.border};font-size:12px;line-height:1.6;color:${BRAND_TOKENS.muted};">
              ${footerNote ? `<p style="margin:0 0 8px 0;">${escapeHtml(footerNote)}</p>` : ""}
              <p style="margin:0 0 6px 0;">
                <a href="${escapeHtml(appUrl)}/settings/preferences" style="color:${BRAND_TOKENS.primary};text-decoration:underline;font-weight:600;">Manage email preferences</a>
                &nbsp;&middot;&nbsp;
                <a href="${escapeHtml(appUrl)}/settings/devices" style="color:${BRAND_TOKENS.primary};text-decoration:underline;font-weight:600;">Active devices</a>
                ${unsubscribeUrl ? `&nbsp;&middot;&nbsp;<a href="${escapeHtml(unsubscribeUrl)}" style="color:${BRAND_TOKENS.muted};text-decoration:underline;">Unsubscribe</a>` : ""}
              </p>
              <p style="margin:0;color:#858094;">&copy; ${year} StudeQ &mdash; Academic Violet Studio. Built for focused learners.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

const formatTimestamp = (dateInput) => {
    const d = dateInput ? new Date(dateInput) : new Date()
    return d.toUTCString()
}

export const buildEmailTemplate = (templateKey, data = {}) => {
    const appUrl = getAppUrl()
    const landingUrl = getLandingUrl()
    const name = data.name || "Scholar"
    const unsub = data.unsubscribeUrl || ""

    switch (templateKey) {
        case "welcome_offer": {
            const credits = data.welcomeCredits ?? 50
            const referralCode = data.referralCode || ""
            const subject = `Welcome to StudeQ, ${name}! Your ${credits} free AI credits are ready`
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;">Welcome to <strong>StudeQ</strong> — your AI study studio for Cornell notes, flashcards, adaptive quizzes, RAG document chat, audio podcasts, and live study rooms.</p>
              ${renderCallout({
                  title: `Welcome Gift Unlocked: ${credits} Free AI Credits`,
                  body: `Start generating notes, quizzes, and study plans right away. Plus, you receive fresh daily credits automatically every day you log in.`,
                  tone: "lavender",
              })}
              ${referralCode ? renderKeyValueTable([["Your Referral Code", referralCode], ["Invite Reward", "Both you & your friend earn bonus AI credits"]]) : ""}
              ${renderButton("Open Your Study Workspace", `${appUrl}/dashboard`)}
              <p style="margin:14px 0 0 0;font-size:13px;color:${BRAND_TOKENS.muted};">Tip: Head to <strong>Settings &rarr; Referrals</strong> anytime to share your link and track earned credits.</p>
            `
            return {
                category: EMAIL_CATEGORIES.SECURITY,
                subject,
                html: renderBrandedLayout({ preheader: `You have ${credits} free AI credits waiting in StudeQ.`, badge: "Welcome", title: `Welcome to StudeQ, ${name}!`, bodyHtml }),
                text: `Welcome to StudeQ, ${name}! Your ${credits} free AI credits are ready. Open your workspace: ${appUrl}/dashboard${referralCode ? ` | Referral code: ${referralCode}` : ""}`,
            }
        }

        case "verify_email_otp": {
            const otp = data.otp || "------"
            const expiresMinutes = data.expiresMinutes || 10
            const subject = `${otp} is your StudeQ verification code`
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;">Use the verification code below to confirm your StudeQ email address:</p>
              <div style="margin:18px 0;padding:18px;text-align:center;background:${BRAND_TOKENS.lavender};border:1px dashed ${BRAND_TOKENS.primary};border-radius:14px;">
                <span style="font-family:'JetBrains Mono',ui-monospace,monospace;font-size:30px;font-weight:800;letter-spacing:0.24em;color:${BRAND_TOKENS.primaryDark};">${escapeHtml(otp)}</span>
              </div>
              <p style="margin:0;font-size:13px;color:${BRAND_TOKENS.muted};">This code expires in <strong>${escapeHtml(expiresMinutes)} minutes</strong>. If you didn't request this, you can safely ignore this email.</p>
            `
            return {
                category: EMAIL_CATEGORIES.SECURITY,
                subject,
                html: renderBrandedLayout({ preheader: `Your StudeQ verification code is ${otp}.`, badge: "Verify Email", title: "Confirm your email address", bodyHtml }),
                text: `Your StudeQ verification code is ${otp}. It expires in ${expiresMinutes} minutes.`,
            }
        }

        case "reset_password_otp": {
            const otp = data.otp || "------"
            const expiresMinutes = data.expiresMinutes || 10
            const subject = `${otp} is your StudeQ password reset code`
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;">We received a request to reset your StudeQ password. Enter this code to continue:</p>
              <div style="margin:18px 0;padding:18px;text-align:center;background:${BRAND_TOKENS.lavender};border:1px dashed ${BRAND_TOKENS.primary};border-radius:14px;">
                <span style="font-family:'JetBrains Mono',ui-monospace,monospace;font-size:30px;font-weight:800;letter-spacing:0.24em;color:${BRAND_TOKENS.primaryDark};">${escapeHtml(otp)}</span>
              </div>
              ${renderCallout({
                  title: "Didn't request a password reset?",
                  body: `Ignore this email — your password will stay unchanged. You can also review your <a href="${escapeHtml(appUrl)}/settings/devices" style="color:${BRAND_TOKENS.primaryDark};font-weight:700;">Active Devices</a>.`,
                  tone: "warn",
              })}
            `
            return {
                category: EMAIL_CATEGORIES.SECURITY,
                subject,
                html: renderBrandedLayout({ preheader: `Your StudeQ password reset code is ${otp}.`, badge: "Security", title: "Reset your StudeQ password", bodyHtml }),
                text: `Your StudeQ password reset code is ${otp}. It expires in ${expiresMinutes} minutes.`,
            }
        }

        case "password_changed": {
            const changedAt = formatTimestamp(data.changedAt)
            const subject = "Your StudeQ password was changed"
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;">This is a confirmation that your StudeQ account password was successfully updated.</p>
              ${renderKeyValueTable([
                  ["Time", changedAt],
                  ["Device", data.deviceName || "Web Browser"],
                  ["IP Address", data.ipAddress || "Unavailable"],
              ])}
              ${renderCallout({
                  title: "Wasn't you?",
                  body: "Reset your password immediately and sign out all active devices from your account security settings.",
                  tone: "danger",
              })}
              ${renderButton("Review Active Devices", `${appUrl}/settings/devices`, "danger")}
            `
            return {
                category: EMAIL_CATEGORIES.SECURITY,
                subject,
                html: renderBrandedLayout({ preheader: "Your StudeQ password was recently updated.", badge: "Security", title: "Password updated", bodyHtml }),
                text: `Hi ${name}, your StudeQ password was changed at ${changedAt}. If this wasn't you, review active devices at ${appUrl}/settings/devices`,
            }
        }

        case "new_device_login": {
            const deviceName = data.deviceName || "Unknown device"
            const loginTime = formatTimestamp(data.loginAt)
            const secureUrl = data.revokeAllUrl || `${appUrl}/settings/devices`
            const subject = `New login to your StudeQ account from ${deviceName}`
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;">We noticed a sign-in to your StudeQ account from a new device or browser.</p>
              ${renderKeyValueTable([
                  ["Device", deviceName],
                  ["Browser / OS", `${data.browser || "Unknown"} on ${data.os || "Unknown"}`],
                  ["IP Address", data.ipAddress || "Unavailable"],
                  ["Time (UTC)", loginTime],
              ])}
              <p style="margin:0 0 8px 0;">If this was you, no action is needed.</p>
              ${renderCallout({
                  title: "Don't recognize this login?",
                  body: `Sign out of all devices immediately and change your password to protect your study workspace.`,
                  tone: "danger",
              })}
              ${renderButton("Log Out All Devices & Secure Account", secureUrl, "danger")}
              ${renderButton("Change Password", `${appUrl}/settings/account`, "secondary")}
            `
            return {
                category: EMAIL_CATEGORIES.SECURITY,
                subject,
                html: renderBrandedLayout({ preheader: `New sign-in from ${deviceName} at ${loginTime}.`, badge: "Login Alert", title: "New device sign-in detected", bodyHtml }),
                text: `New login to StudeQ from ${deviceName} (${data.ipAddress || "Unknown IP"}) at ${loginTime}. If this wasn't you, sign out all devices: ${secureUrl}`,
            }
        }

        case "suspicious_activity": {
            const reason = data.reason || "Multiple failed sign-in attempts detected on your account"
            const occurredAt = formatTimestamp(data.occurredAt)
            const secureUrl = data.revokeAllUrl || `${appUrl}/settings/devices`
            const subject = "Urgent: Suspicious activity detected on your StudeQ account"
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              ${renderCallout({
                  title: "Action Recommended: Unusual Account Activity",
                  body: escapeHtml(reason),
                  tone: "danger",
              })}
              ${renderKeyValueTable([
                  ["Detected Event", data.eventLabel || "Repeated failed logins"],
                  ["Device / Agent", data.deviceName || "Unrecognized client"],
                  ["IP Address", data.ipAddress || "Unavailable"],
                  ["Time (UTC)", occurredAt],
              ])}
              <p style="margin:0 0 8px 0;">For your safety, we recommend signing out of all active sessions and updating your password right away.</p>
              ${renderButton("Log Out From All Devices", secureUrl, "danger")}
              ${renderButton("Change Your Password", `${appUrl}/settings/account`, "secondary")}
            `
            return {
                category: EMAIL_CATEGORIES.SECURITY,
                subject,
                html: renderBrandedLayout({ preheader: "Unusual sign-in activity detected on your StudeQ account.", badge: "Security Alert", title: "Suspicious activity detected", bodyHtml }),
                text: `Suspicious activity on your StudeQ account: ${reason} (IP: ${data.ipAddress || "Unknown"}, Time: ${occurredAt}). Sign out all devices: ${secureUrl}`,
            }
        }

        case "all_devices_logged_out": {
            const revokedCount = data.revokedCount ?? 1
            const subject = "All devices have been signed out of StudeQ"
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;">We signed out <strong>${escapeHtml(revokedCount)}</strong> active session${revokedCount === 1 ? "" : "s"} on your StudeQ account as requested.</p>
              ${renderKeyValueTable([
                  ["Sessions Revoked", String(revokedCount)],
                  ["Time (UTC)", formatTimestamp(data.revokedAt)],
                  ["Triggered From", data.deviceName || "Security Action"],
              ])}
              ${renderButton("Sign In Again", `${appUrl}/login`)}
            `
            return {
                category: EMAIL_CATEGORIES.SECURITY,
                subject,
                html: renderBrandedLayout({ preheader: `${revokedCount} active StudeQ session(s) signed out.`, badge: "Security", title: "All devices signed out", bodyHtml }),
                text: `Hi ${name}, ${revokedCount} active StudeQ session(s) were signed out.`,
            }
        }

        case "payment_receipt": {
            const receiptNumber = data.receiptNumber || "STQ-RECEIPT"
            const currencySymbol = data.currency === "USD" ? "$" : "₹"
            const fmt = (minor) => `${currencySymbol}${(Number(minor || 0) / 100).toFixed(2)}`
            const subject = `StudeQ Payment Receipt #${receiptNumber} — ${fmt(data.totalMinor)}`
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;">Thank you for upgrading with <strong>StudeQ</strong>! Your payment has been confirmed and your account benefits are active.</p>
              ${renderKeyValueTable([
                  ["Receipt Number", receiptNumber],
                  ["Item", data.itemLabel || data.planId || data.packId || "StudeQ Purchase"],
                  ["Subtotal", fmt(data.subtotalMinor)],
                  ...(data.discountMinor ? [["Discount", `-${fmt(data.discountMinor)}`]] : []),
                  ...(data.taxMinor ? [[`GST (${data.taxRatePercent || 18}%)`, fmt(data.taxMinor)]] : []),
                  ["Total Paid", fmt(data.totalMinor)],
                  ["Payment ID", data.providerPaymentId || "Confirmed"],
                  ["Credits Added", data.creditsGranted ? `+${data.creditsGranted} AI Credits` : "Active on plan"],
              ])}
              ${renderButton("View Billing & Receipts", `${appUrl}/settings/billing`)}
            `
            return {
                category: EMAIL_CATEGORIES.BILLING,
                subject,
                html: renderBrandedLayout({ preheader: `Receipt #${receiptNumber} for ${fmt(data.totalMinor)}.`, badge: "Tax Receipt", title: "Payment confirmed!", bodyHtml }),
                text: `StudeQ Receipt #${receiptNumber}: Total paid ${fmt(data.totalMinor)}. View billing: ${appUrl}/settings/billing`,
            }
        }

        case "payment_failed": {
            const subject = "Action needed: Your StudeQ payment could not be completed"
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;">Your recent StudeQ checkout attempt did not go through. No credits or plan charges were applied.</p>
              ${renderKeyValueTable([
                  ["Order Ref", data.receiptNumber || data.providerOrderId || "—"],
                  ["Reason", data.failureReason || "Bank or payment gateway declined the transaction"],
              ])}
              ${renderButton("Retry Payment", `${appUrl}/settings/billing`)}
            `
            return {
                category: EMAIL_CATEGORIES.BILLING,
                subject,
                html: renderBrandedLayout({ preheader: "Your StudeQ payment attempt did not complete.", badge: "Billing", title: "Payment unsuccessful", bodyHtml }),
                text: `Your StudeQ payment could not be completed (${data.failureReason || "declined"}). Retry at ${appUrl}/settings/billing`,
            }
        }

        case "payment_refunded": {
            const subject = `Refund processed for StudeQ order #${data.receiptNumber || ""}`.trim()
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;">A refund or payment dispute was processed for your StudeQ order. Per our billing policy, unspent credits from this order have been revoked and your plan has been returned to <strong>Free Scholar</strong>.</p>
              ${renderKeyValueTable([
                  ["Receipt Number", data.receiptNumber || "—"],
                  ["Status", data.status || "Refunded"],
                  ["Credits Revoked", `${data.revokedCredits ?? 0} unspent credits`],
              ])}
              ${renderButton("View Billing History", `${appUrl}/settings/billing`, "secondary")}
            `
            return {
                category: EMAIL_CATEGORIES.BILLING,
                subject,
                html: renderBrandedLayout({ preheader: "Your StudeQ refund/dispute has been processed.", badge: "Billing", title: "Refund & account update", bodyHtml }),
                text: `Refund processed for StudeQ order ${data.receiptNumber || ""}. Unspent credits revoked: ${data.revokedCredits ?? 0}.`,
            }
        }

        case "credits_expiring": {
            const amount = data.expiringCredits || 0
            const expiresAt = formatTimestamp(data.expiresAt)
            const subject = `${amount} StudeQ AI credits are expiring soon`
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;">Heads up! You have <strong>${escapeHtml(amount)} AI credits</strong> scheduled to expire soon. Put them to work on notes, flashcards, quizzes, or podcast summaries before they reset.</p>
              ${renderKeyValueTable([
                  ["Expiring Credits", `${amount} credits`],
                  ["Bucket", data.bucket || "Bonus / Promotional"],
                  ["Expires On", expiresAt],
              ])}
              ${renderButton("Use Your Credits Now", `${appUrl}/dashboard`)}
            `
            return {
                category: EMAIL_CATEGORIES.BILLING,
                subject,
                html: renderBrandedLayout({ preheader: `${amount} StudeQ AI credits expire soon.`, badge: "Credits", title: "Don't let your AI credits expire", bodyHtml, unsubscribeUrl: unsub }),
                text: `Hi ${name}, ${amount} of your StudeQ AI credits expire on ${expiresAt}. Use them at ${appUrl}/dashboard`,
            }
        }

        case "plan_expiring": {
            const daysLeft = data.daysLeft ?? 3
            const subject = `Your StudeQ ${data.planName || "Pro"} plan expires in ${daysLeft} days`
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;">Your prepaid <strong>${escapeHtml(data.planName || "Student Pro")}</strong> access ends in <strong>${escapeHtml(daysLeft)} days</strong>. Renew anytime — StudeQ never auto-debits prepaid plans without your consent.</p>
              ${renderButton("Renew Your Plan", `${appUrl}/settings/billing`)}
            `
            return {
                category: EMAIL_CATEGORIES.BILLING,
                subject,
                html: renderBrandedLayout({ preheader: `Your StudeQ plan expires in ${daysLeft} days.`, badge: "Renewal", title: "Prepaid plan renewal reminder", bodyHtml, unsubscribeUrl: unsub }),
                text: `Your StudeQ ${data.planName || "Pro"} plan expires in ${daysLeft} days. Renew at ${appUrl}/settings/billing`,
            }
        }

        case "referral_joined": {
            const friendName = data.friendName || "A friend"
            const subject = `${friendName} just joined StudeQ with your referral link!`
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;"><strong>${escapeHtml(friendName)}</strong> signed up using your StudeQ referral link! As soon as they complete their first AI study action, bonus credits will be added automatically to both of your accounts.</p>
              ${renderButton("Track Referral Progress", `${appUrl}/settings/referrals`)}
            `
            return {
                category: EMAIL_CATEGORIES.REFERRAL,
                subject,
                html: renderBrandedLayout({ preheader: `${friendName} joined StudeQ using your invite!`, badge: "Referrals", title: "Your invite worked!", bodyHtml, unsubscribeUrl: unsub }),
                text: `${friendName} joined StudeQ using your referral link! Track rewards at ${appUrl}/settings/referrals`,
            }
        }

        case "referral_rewarded": {
            const credits = data.creditsEarned || 50
            const friendName = data.friendName || "your friend"
            const subject = `You just earned +${credits} AI credits from your StudeQ referral!`
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              ${renderCallout({
                  title: `+${credits} Referral AI Credits Added!`,
                  body: `Your referral with <strong>${escapeHtml(friendName)}</strong> is complete, and your bonus credits are live in your ledger.`,
                  tone: "success",
              })}
              ${renderButton("View Referral History", `${appUrl}/settings/referrals`)}
            `
            return {
                category: EMAIL_CATEGORIES.REFERRAL,
                subject,
                html: renderBrandedLayout({ preheader: `You earned +${credits} StudeQ AI credits!`, badge: "Reward", title: "Referral credits unlocked!", bodyHtml, unsubscribeUrl: unsub }),
                text: `You earned +${credits} StudeQ AI credits from your referral with ${friendName}! View history: ${appUrl}/settings/referrals`,
            }
        }

        case "weekly_digest": {
            const subject = `Your StudeQ Weekly Study Digest — ${data.xpEarned || 0} XP earned`
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;">Here's a quick look at your study momentum this week on StudeQ:</p>
              ${renderKeyValueTable([
                  ["Current Streak", `${data.streak ?? 0} days`],
                  ["XP Earned", `${data.xpEarned ?? 0} XP`],
                  ["Available AI Credits", `${data.creditsRemaining ?? 0} credits`],
                  ["Active Plan", data.planName || "Free Scholar"],
              ])}
              ${renderButton("Continue Studying", `${appUrl}/dashboard`)}
            `
            return {
                category: EMAIL_CATEGORIES.STUDY,
                subject,
                html: renderBrandedLayout({ preheader: `Your weekly StudeQ recap: ${data.streak ?? 0}-day streak.`, badge: "Weekly Digest", title: "Your weekly study recap", bodyHtml, unsubscribeUrl: unsub }),
                text: `Weekly StudeQ Digest: ${data.streak ?? 0}-day streak, ${data.xpEarned ?? 0} XP, ${data.creditsRemaining ?? 0} credits left. Study at ${appUrl}/dashboard`,
            }
        }

        case "streak_at_risk": {
            const streak = data.streak || 1
            const subject = `Keep your ${streak}-day StudeQ study streak alive!`
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;">You've built a <strong>${escapeHtml(streak)}-day study streak</strong> on StudeQ. Complete one quick flashcard review or 5-question quiz today to keep it going.</p>
              ${renderButton("Protect My Streak", `${appUrl}/dashboard`)}
            `
            return {
                category: EMAIL_CATEGORIES.STUDY,
                subject,
                html: renderBrandedLayout({ preheader: `Your ${streak}-day StudeQ streak needs a quick session today.`, badge: "Streak", title: `Keep your ${streak}-day streak alive`, bodyHtml, unsubscribeUrl: unsub }),
                text: `Protect your ${streak}-day StudeQ study streak today: ${appUrl}/dashboard`,
            }
        }

        case "timetable_ics": {
            const subject = "Your StudeQ Study Timetable (.ics Calendar File)"
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;">Your StudeQ study timetable calendar file is attached to this email. Open the <code>.ics</code> attachment to import your sessions directly into Google Calendar, Apple Calendar, or Outlook.</p>
              ${renderButton("Open Timetable in StudeQ", `${appUrl}/timetable`, "secondary")}
            `
            return {
                category: EMAIL_CATEGORIES.STUDY,
                subject,
                html: renderBrandedLayout({ preheader: "Your StudeQ timetable .ics file is attached.", badge: "Timetable", title: "Your study calendar is ready", bodyHtml, unsubscribeUrl: unsub }),
                text: `Hi ${name}, your StudeQ timetable .ics file is attached to this email.`,
            }
        }

        case "study_room_invite": {
            const inviter = data.inviterName || "A fellow scholar"
            const roomName = data.roomName || "Study Room"
            const joinUrl = data.joinUrl || `${appUrl}/rooms`
            const subject = `${inviter} invited you to "${roomName}" on StudeQ`
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;"><strong>${escapeHtml(inviter)}</strong> invited you to collaborate and compete in a live quiz battle inside <strong>${escapeHtml(roomName)}</strong>.</p>
              ${data.inviteCode ? renderKeyValueTable([["Room Name", roomName], ["Invite Code", data.inviteCode]]) : ""}
              ${renderButton("Join Study Room", joinUrl)}
            `
            return {
                category: EMAIL_CATEGORIES.STUDY,
                subject,
                html: renderBrandedLayout({ preheader: `${inviter} invited you to ${roomName} on StudeQ.`, badge: "Study Room", title: "You're invited to a Study Room", bodyHtml, unsubscribeUrl: unsub }),
                text: `${inviter} invited you to "${roomName}" on StudeQ. Join here: ${joinUrl}`,
            }
        }

        case "blog_post_published": {
            const postTitle = data.title || "New Study Guide on the StudeQ Blog"
            const excerpt = data.excerpt || "Read our latest evidence-backed study guide and AI workflow tips."
            const postUrl = data.url || `${landingUrl}/blog`
            const tag = data.tag || "New on the Blog"
            const readTime = data.readTime || "5 min read"
            const subject = `New on StudeQ Blog: ${postTitle}`
            const bodyHtml = `
              <p style="margin:0 0 10px 0;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:${BRAND_TOKENS.primary};">${escapeHtml(tag)} &middot; ${escapeHtml(readTime)}</p>
              <p style="margin:0 0 14px 0;">Hi ${escapeHtml(name)}, we just published a fresh article we think you'll find genuinely useful for your studies:</p>
              <div style="margin:16px 0;padding:18px 20px;background:${BRAND_TOKENS.paperBg};border:1px solid ${BRAND_TOKENS.border};border-left:4px solid ${BRAND_TOKENS.primary};border-radius:12px;">
                <div style="font-size:17px;font-weight:800;color:${BRAND_TOKENS.ink};margin-bottom:8px;">${escapeHtml(postTitle)}</div>
                <div style="font-size:14px;line-height:1.6;color:${BRAND_TOKENS.muted};">${escapeHtml(excerpt)}</div>
              </div>
              ${renderButton(data.ctaLabel || "Read Full Article", postUrl)}
            `
            return {
                category: EMAIL_CATEGORIES.MARKETING,
                subject,
                html: renderBrandedLayout({
                    preheader: excerpt,
                    badge: "StudeQ Blog",
                    title: postTitle,
                    bodyHtml,
                    footerNote: "You're receiving this because you're subscribed to StudeQ blog & study tips.",
                    unsubscribeUrl: unsub,
                }),
                text: `New StudeQ Blog Post: ${postTitle}\n\n${excerpt}\n\nRead here: ${postUrl}${unsub ? `\nUnsubscribe: ${unsub}` : ""}`,
            }
        }

        case "feature_announcement": {
            const featureTitle = data.title || "Something New Just Landed in StudeQ"
            const summary = data.summary || "We just shipped a major upgrade to help you study smarter."
            const highlights = Array.isArray(data.highlights) ? data.highlights : []
            const ctaUrl = data.url || `${appUrl}/dashboard`
            const subject = `New in StudeQ: ${featureTitle}`
            const highlightsHtml = highlights.length
                ? `<ul style="margin:14px 0;padding-left:20px;color:${BRAND_TOKENS.ink};">${highlights
                      .map((item) => `<li style="margin:6px 0;font-size:14px;line-height:1.5;">${escapeHtml(item)}</li>`)
                      .join("")}</ul>`
                : ""
            const bodyHtml = `
              <p style="margin:0 0 12px 0;">Hi ${escapeHtml(name)},</p>
              <p style="margin:0 0 12px 0;">${escapeHtml(summary)}</p>
              ${highlightsHtml}
              ${renderButton(data.ctaLabel || "Try It in StudeQ", ctaUrl)}
            `
            return {
                category: EMAIL_CATEGORIES.PRODUCT,
                subject,
                html: renderBrandedLayout({
                    preheader: summary,
                    badge: "What's New",
                    title: featureTitle,
                    bodyHtml,
                    footerNote: "You're receiving this because you opted into StudeQ product & feature updates.",
                    unsubscribeUrl: unsub,
                }),
                text: `New in StudeQ: ${featureTitle}\n\n${summary}\n${highlights.map((h) => `- ${h}`).join("\n")}\n\nTry it: ${ctaUrl}${unsub ? `\nUnsubscribe: ${unsub}` : ""}`,
            }
        }

        default:
            throw new Error(`Unknown email template key: ${templateKey}`)
    }
}
