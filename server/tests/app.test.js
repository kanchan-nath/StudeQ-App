process.env.NODE_ENV = "test"
process.env.CORS_ORIGINS = "https://studeq.onrender.com, https://app-studeq.onrender.com"

const request = (await import("supertest")).default
const { app } = await import("../app.js")
const { getAllowedOrigins } = await import("../configs/cors.js")

describe("Server Express App & Render Static CORS", () => {
    test("getAllowedOrigins trims whitespace around comma-separated origins", () => {
        expect(getAllowedOrigins()).toEqual([
            "https://studeq.onrender.com",
            "https://app-studeq.onrender.com",
        ])
    })

    test("GET /api/health returns 200 liveness payload", async () => {
        const res = await request(app).get("/api/health")

        expect(res.status).toBe(200)
        expect(res.body.success).toBe(true)
        expect(res.body.data.status).toBe("ok")
        expect(typeof res.body.data.uptime).toBe("number")
    })

    test("GET /api/unknown-route returns 404 JSON", async () => {
        const res = await request(app).get("/api/nonexistent-endpoint")

        expect(res.status).toBe(404)
        expect(res.body.success).toBe(false)
        expect(res.body.message).toBe("Route not found")
    })

    test("allows CORS for both landing and client Render static origins", async () => {
        for (const origin of [
            "https://studeq.onrender.com",
            "https://app-studeq.onrender.com",
        ]) {
            const res = await request(app)
                .get("/api/health")
                .set("Origin", origin)

            expect(res.status).toBe(200)
            expect(res.headers["access-control-allow-origin"]).toBe(origin)
            expect(res.headers["access-control-allow-credentials"]).toBe("true")
        }
    })

    test("does not grant CORS header to unlisted origins", async () => {
        const res = await request(app)
            .get("/api/health")
            .set("Origin", "https://untrusted.example.com")

        expect(res.status).toBe(200)
        expect(res.headers["access-control-allow-origin"]).toBeUndefined()
    })
})
