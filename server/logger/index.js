import developmentLogger from "./developmentLogger.js"
import productionLogger from "./productionLogger.js"

const env = process.env.NODE_ENV || "development"
const logger = env === "production" ? productionLogger() : developmentLogger()

export default logger
