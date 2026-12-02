import mongoose from "mongoose"
import logger from "../logger/index.js"

export const getMongoConnectionConfig = () => {
    const uri = process.env.MONGO_URI
    const dbName = process.env.MONGO_DB_NAME || undefined
    return {
        uri,
        options: {
            ...(dbName ? { dbName } : {}),
            serverSelectionTimeoutMS: 5000,
            maxPoolSize: Number(process.env.MONGO_POOL_SIZE) || 10,
        },
    }
}

const connectDB = async () => {
    try {
        const { uri, options } = getMongoConnectionConfig()
        const connectionInstance = await mongoose.connect(uri, options)
        logger.info("MongoDB connected", {
            host: connectionInstance.connection.host,
            db: connectionInstance.connection.name,
        })

        mongoose.connection.on("disconnected", () =>
            console.warn("MongoDB disconnected — attempting reconnect...")
        )
        mongoose.connection.on("reconnected", () =>
            logger.info("MongoDB reconnected")
        )
        mongoose.connection.on("error", (err) =>
            console.error("MongoDB runtime error:", err.message)
        )
    } catch (error) {
        console.error("MONGODB connection FAILED ", error.message)
        process.exit(1)
    }
}

export { connectDB }
