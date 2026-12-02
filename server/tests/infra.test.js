import { jest } from "@jest/globals"
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"

process.env.NODE_ENV = "test"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, "../..")

const { getMongoConnectionConfig } = await import("../lib/mongoClient.js")
const { getRazorpay } = await import("../lib/razorpay.js")
const { startAIWorker, stopAIWorker } = await import("../services/worker.js")

describe("Render Free-Tier Infrastructure Helpers", () => {
    const originalEnv = { ...process.env }

    afterEach(async () => {
        await stopAIWorker()
        process.env = { ...originalEnv }
    })

    test("getMongoConnectionConfig passes dbName via options without corrupting Atlas query strings", () => {
        process.env.MONGO_URI = "mongodb+srv://user:pass@cluster.mongodb.net/?retryWrites=true&w=majority"
        process.env.MONGO_DB_NAME = "studeq"

        const config = getMongoConnectionConfig()

        expect(config.uri).toBe("mongodb+srv://user:pass@cluster.mongodb.net/?retryWrites=true&w=majority")
        expect(config.options.dbName).toBe("studeq")
    })

    test("getRazorpay throws clear error only when invoked without credentials", () => {
        delete process.env.RAZORPAY_KEY_ID
        delete process.env.RAZORPAY_KEY_SECRET

        expect(() => getRazorpay()).toThrow("RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET missing from env")
    })

    test("startAIWorker skips safely when REDIS_URL is unset", () => {
        delete process.env.REDIS_URL
        expect(startAIWorker()).toBeNull()
    })

    test("startAIWorker and stopAIWorker manage embedded BullMQ worker lifecycle", async () => {
        process.env.REDIS_URL = "rediss://default:token@upstash.io:6379"

        const mockWorkerInstance = {
            on: jest.fn(),
            close: jest.fn().mockResolvedValue(undefined),
        }
        const MockWorker = jest.fn(() => mockWorkerInstance)
        const mockRedisInstance = { disconnect: jest.fn() }
        const MockRedis = jest.fn(() => mockRedisInstance)

        const worker = startAIWorker({ WorkerClass: MockWorker, RedisClass: MockRedis })

        expect(worker).toBe(mockWorkerInstance)
        expect(MockRedis).toHaveBeenCalledWith(
            "rediss://default:token@upstash.io:6379",
            expect.objectContaining({ maxRetriesPerRequest: null, tls: {} })
        )
        expect(MockWorker).toHaveBeenCalledWith(
            "ai-response-handler",
            expect.any(Function),
            expect.objectContaining({ connection: mockRedisInstance })
        )

        await stopAIWorker()
        expect(mockWorkerInstance.close).toHaveBeenCalledTimes(1)
        expect(mockRedisInstance.disconnect).toHaveBeenCalledTimes(1)
    })

    test("render.yaml configures static landing + static client with SPA rewrite + free node API", () => {
        const renderYamlPath = path.join(repoRoot, "render.yaml")
        expect(fs.existsSync(renderYamlPath)).toBe(true)

        const content = fs.readFileSync(renderYamlPath, "utf8")
        expect(content).toContain("rootDir: landing")
        expect(content).toContain("staticPublishPath: out")
        expect(content).toContain("rootDir: client")
        expect(content).toContain("staticPublishPath: dist")
        expect(content).toContain("destination: /index.html")
        expect(content).toContain("rootDir: server")
        expect(content).toContain("runtime: node")
        expect(content).toContain("plan: free")
        expect(content).toContain("healthCheckPath: /api/health")
        expect(content).toContain("RUN_EMBEDDED_WORKER")
    })
})
