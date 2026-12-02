import nodemailer from "nodemailer"
import logger from "../../logger/index.js"

/**
 * Sends OTP verification or password-reset codes over SMTP when configured,
 * falling back cleanly to structured log preview in dev/test without failing.
 */
export const createOtpMailer = ({ transportFactory = nodemailer.createTransport } = {}) => {
    let transporter = null

    const getTransport = () => {
        if (transporter) return transporter
        const smtpPass = process.env.SMTP_PASS || process.env.SMTP_APP_PASSWORD
        const smtpHost = process.env.SMTP_HOST || (process.env.SMTP_USER ? "smtp.gmail.com" : "")
        if (!smtpHost || !process.env.SMTP_USER || !smtpPass) {
            return null
        }
        transporter = transportFactory({
            host: smtpHost,
            port: Number(process.env.SMTP_PORT || 587),
            secure: Number(process.env.SMTP_PORT || 587) === 465,
            auth: {
                user: process.env.SMTP_USER,
                pass: smtpPass,
            },
        })
        return transporter
    }

    const sendOtpEmail = async ({ email, otp, purpose = "verify_email" }) => {
        const subject =
            purpose === "reset_password"
                ? "StudeQ Password Reset Code"
                : "Verify your StudeQ email address"
        const text = `Your StudeQ verification code is ${otp}. It expires in 10 minutes.`

        const transport = getTransport()
        if (!transport) {
            logger.info(`OTP email preview (SMTP unconfigured) for ${email} [${purpose}]: ${otp}`)
            return { delivered: false, previewMode: true }
        }

        await transport.sendMail({
            from: process.env.SMTP_FROM || process.env.SMTP_USER,
            to: email,
            subject,
            text,
        })
        return { delivered: true, previewMode: false }
    }

    return { sendOtpEmail }
}

const defaultOtpMailer = createOtpMailer()
export default defaultOtpMailer
