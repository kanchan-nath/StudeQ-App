import defaultEmailService from "../../services/emailService.js"
import defaultSmtpTransport from "./smtpTransport.js"

/**
 * Branded OTP mailer adapter for email verification and password reset.
 * Uses StudeQ Academic Violet Studio HTML templates via SMTP transport.
 */
export const createOtpMailer = ({
    emailService = defaultEmailService,
    transportFactory = null,
} = {}) => {
    const sendOtpEmail = async ({ email, otp, purpose = "verify_email", name = "Scholar", userId = null }) => {
        const templateKey = purpose === "reset_password" ? "reset_password_otp" : "verify_email_otp"

        if (transportFactory) {
            const { createSmtpTransport } = await import("./smtpTransport.js")
            const { createEmailService } = await import("../../services/emailService.js")
            const customService = createEmailService({
                smtpTransport: createSmtpTransport({ transportFactory }),
                prismaClient: null,
            })
            return customService.sendTemplateEmail({
                to: email,
                userId,
                templateKey,
                data: { name, otp, expiresMinutes: 10 },
                forceSend: true,
            })
        }

        return emailService.sendTemplateEmail({
            to: email,
            userId,
            templateKey,
            data: { name, otp, expiresMinutes: 10 },
            forceSend: true,
        })
    }

    return { sendOtpEmail, verifyConnection: defaultSmtpTransport.verifyConnection }
}

const defaultOtpMailer = createOtpMailer()
export default defaultOtpMailer
