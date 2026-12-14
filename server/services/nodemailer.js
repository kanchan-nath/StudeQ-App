import path from "path"
import defaultEmailService from "./emailService.js"

/**
 * Sends a branded StudeQ timetable .ics export email to the target user.
 * Replaces legacy hardcoded recipient with dynamic user email.
 */
const mailICSFile = async (outputPath, { to, name = "Scholar", userId = null } = {}) => {
    const fileName = path.basename(outputPath)
    const recipient = (to || process.env.SMTP_USER || "").trim()

    return defaultEmailService.sendTemplateEmail({
        to: recipient,
        userId,
        templateKey: "timetable_ics",
        data: { name },
        attachments: [
            {
                filename: fileName,
                path: outputPath,
            },
        ],
    })
}

export default mailICSFile
