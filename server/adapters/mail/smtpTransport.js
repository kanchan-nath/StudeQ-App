import nodemailer from "nodemailer"
import logger from "../../logger/index.js"

/**
 * Lazy-singleton SMTP transport adapter using Nodemailer.
 * Reads SMTP_USER + SMTP_APP_PASSWORD (or SMTP_PASS) from environment.
 * Defaults to Gmail SMTP (smtp.gmail.com:587) when SMTP_HOST is omitted.
 */
export const createSmtpTransport = ({ transportFactory = nodemailer.createTransport } = {}) => {
    let transporter = null
    let cachedSignature = null

    const getConfig = () => {
        const user = (process.env.SMTP_USER || "").trim()
        const pass = (process.env.SMTP_APP_PASSWORD || process.env.SMTP_PASS || "").replace(/\s+/g, "")
        const host = (process.env.SMTP_HOST || (user ? "smtp.gmail.com" : "")).trim()
        const port = Number(process.env.SMTP_PORT || 587)
        const secure = process.env.SMTP_SECURE
            ? process.env.SMTP_SECURE === "true"
            : port === 465
        const from = (process.env.SMTP_FROM || (user ? `StudeQ <${user}>` : "StudeQ <no-reply@studeq.app>")).trim()

        return { user, pass, host, port, secure, from }
    }

    const isConfigured = () => {
        const cfg = getConfig()
        return Boolean(cfg.host && cfg.user && cfg.pass && !cfg.user.startsWith("replace-with"))
    }

    const getTransport = () => {
        if (!isConfigured()) return null
        const cfg = getConfig()
        const sig = `${cfg.host}:${cfg.port}:${cfg.user}:${cfg.pass.length}`
        if (transporter && cachedSignature === sig) return transporter

        transporter = transportFactory({
            host: cfg.host,
            port: cfg.port,
            secure: cfg.secure,
            auth: {
                user: cfg.user,
                pass: cfg.pass,
            },
        })
        cachedSignature = sig
        return transporter
    }

    const verifyConnection = async () => {
        const transport = getTransport()
        if (!transport) {
            return { ok: false, configured: false, reason: "SMTP credentials not configured" }
        }
        await transport.verify()
        return { ok: true, configured: true, user: getConfig().user }
    }

    const sendMail = async ({ to, subject, html, text, attachments = [], replyTo, headers = {} }) => {
        const cfg = getConfig()
        const transport = getTransport()

        if (!transport) {
            logger.info(`SMTP preview mode (unconfigured): to=${to} subject="${subject}"`)
            return {
                delivered: false,
                previewMode: true,
                messageId: `preview_${Date.now()}`,
            }
        }

        const info = await transport.sendMail({
            from: cfg.from,
            to,
            subject,
            html,
            text,
            ...(replyTo ? { replyTo } : {}),
            ...(attachments?.length ? { attachments } : {}),
            ...(Object.keys(headers).length ? { headers } : {}),
        })

        return {
            delivered: true,
            previewMode: false,
            messageId: info?.messageId || null,
            accepted: info?.accepted || [],
        }
    }

    const reset = () => {
        transporter = null
        cachedSignature = null
    }

    return {
        getConfig,
        isConfigured,
        verifyConnection,
        sendMail,
        reset,
    }
}

const defaultSmtpTransport = createSmtpTransport()
export default defaultSmtpTransport
