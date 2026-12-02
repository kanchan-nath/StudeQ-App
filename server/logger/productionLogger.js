import { createLogger, format, transports } from "winston"
import { WinstonTransport as AxiomTransport } from "@axiomhq/winston"

const productionLogger = () => {
    const { combine, timestamp, errors, json, printf } = format

    const consoleFormat = printf(({ level, message, timestamp: ts, stack }) => {
        return `${level}: ${ts}  ${stack || message}`
    })

    const activeTransports = [
        new transports.Console({
            format: combine(timestamp(), consoleFormat),
        }),
    ]

    if (process.env.AXIOM_DATASET && process.env.AXIOM_TOKEN) {
        activeTransports.push(
            new AxiomTransport({
                dataset: process.env.AXIOM_DATASET,
                token: process.env.AXIOM_TOKEN,
            })
        )
    }

    const logger = createLogger({
        level: "info",
        format: combine(timestamp(), errors({ stack: true }), json()),
        defaultMeta: {
            service: "studeq-backend",
            env: process.env.NODE_ENV,
        },
        transports: activeTransports,
        exitOnError: false,
    })

    logger.exceptions.handle(
        new transports.Console({ format: combine(timestamp(), consoleFormat) })
    )

    process.on("unhandledRejection", (reason) => {
        logger.error(`Unhandled Rejection: ${reason}`)
    })

    return logger
}

export default productionLogger
