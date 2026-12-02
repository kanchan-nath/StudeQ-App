import logger from "../logger/index.js"

const isTestWithoutDb = process.env.NODE_ENV === "test" && !process.env.POSTGRES_URL

if (!process.env.POSTGRES_URL && !isTestWithoutDb) {
    throw new Error("Missing required env var: POSTGRES_URL")
}

let pool = null
let prisma

if (isTestWithoutDb) {
    prisma = {
        $queryRaw: async () => [{ "?column?": 1 }],
        $disconnect: async () => {},
    }
} else {
    const [{ PrismaClient }, { PrismaPg }, { default: pg }] = await Promise.all([
        import("@prisma/client"),
        import("@prisma/adapter-pg"),
        import("pg"),
    ])

    pool = new pg.Pool({
        connectionString: process.env.POSTGRES_URL,
        max: Number(process.env.DB_POOL_MAX) || 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
    })

    const adapter = new PrismaPg(pool)
    prisma = new PrismaClient({
        adapter,
        log: process.env.NODE_ENV === "development"
            ? ["query", "warn", "error"]
            : ["warn", "error"],
    })
}

export const disconnectPrisma = async () => {
    logger.info("Prisma Disconnected successfully")
    await prisma.$disconnect()
    if (pool) {
        await pool.end()
    }
}

export default prisma
