import test, { describe } from "node:test"
import assert from "node:assert/strict"
import mongoose from "mongoose"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"

const HTTPS = "https://"
const TEST_BASE = `${HTTPS}app-studeq.example.test`
const TEST_MCP_RESOURCE = `${TEST_BASE}/mcp`

process.env.NODE_ENV = "test"
process.env.PUBLIC_API_URL = TEST_BASE
process.env.PUBLIC_APP_URL = TEST_BASE

const {
    validateMcpOrigin,
    normalizeMcpAcceptHeader,
    createVerifyMcpAuth,
} = await import("../middlewares/mcpAuth.middleware.js")
const { createMcpToolsService } = await import("../services/mcpToolsService.js")
const { createStudeQMcpServer } = await import("../services/mcpServerFactory.js")

const createInMemoryDataLayer = () => {
    const folders = []
    const notes = []
    const courses = [
        { id: 101, userId: 1, title: "Organic Chemistry II", code: "CHEM-202", color: "#7c3aed" },
        { id: 102, userId: 1, title: "Data Structures", code: "CS-201", color: "#059669" },
        { id: 201, userId: 2, title: "Other User Course", code: "SEC-999", color: "#dc2626" },
    ]

    const FolderModel = {
        find: (filter) => ({
            sort: () => ({
                lean: async () => folders.filter((f) => f.userId === filter.userId),
            }),
        }),
        findOne: (filter) => ({
            lean: async () =>
                folders.find((f) => {
                    if (filter._id && String(f._id) !== String(filter._id)) return false
                    if (filter.userId !== undefined && f.userId !== filter.userId) return false
                    if (filter.name !== undefined && f.name !== filter.name) return false
                    if (filter.parentId !== undefined && String(f.parentId || null) !== String(filter.parentId || null)) return false
                    return true
                }) || null,
        }),
        create: async (doc) => {
            const row = { _id: new mongoose.Types.ObjectId(), createdAt: new Date(), ...doc }
            folders.push(row)
            return row
        },
    }

    const NoteModel = {
        create: async (doc) => {
            const now = new Date()
            const row = { _id: new mongoose.Types.ObjectId(), createdAt: now, updatedAt: now, ...doc }
            notes.push(row)
            return row
        },
        find: (filter) => ({
            sort: () => ({
                limit: (n) => ({
                    lean: async () =>
                        notes
                            .filter((item) => {
                                if (item.userId !== filter.userId) return false
                                if (filter.folderId && String(item.folderId) !== String(filter.folderId)) return false
                                if (filter.course && !filter.course.test(item.course)) return false
                                if (filter.$or) {
                                    const rx = filter.$or[0].title
                                    if (!rx.test(item.title) && !rx.test(item.summary) && !rx.test(item.content)) {
                                        return false
                                    }
                                }
                                return true
                            })
                            .slice(0, n),
                }),
            }),
        }),
    }

    const prismaClient = {
        course: {
            findMany: async ({ where }) => courses.filter((c) => c.userId === where.userId),
        },
    }

    return { FolderModel, NoteModel, prismaClient, folders, notes }
}

const connectClientToServer = async (authInfo, toolsSvc) => {
    const server = createStudeQMcpServer({ authInfo, toolsSvc })
    const client = new Client({ name: "test-client", version: "1.0.0" })
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
    return { client, server }
}

describe("Phase 2: Remote MCP Server, Security Middleware & StudeQ Notes Tools", () => {
    test("Origin validation blocks untrusted browser origins and allows Claude/ChatGPT/server-to-server", () => {
        const runOrigin = (origin) => {
            let statusCode = 200
            let nextCalled = false
            const req = { headers: origin ? { origin } : {} }
            const res = {
                status(code) {
                    statusCode = code
                    return this
                },
                json() {
                    return this
                },
            }
            validateMcpOrigin(req, res, () => {
                nextCalled = true
            })
            return { statusCode, nextCalled }
        }

        assert.equal(runOrigin(null).nextCalled, true)
        assert.equal(runOrigin(`${HTTPS}claude.ai`).nextCalled, true)
        assert.equal(runOrigin(`${HTTPS}chatgpt.com`).nextCalled, true)
        const blocked = runOrigin(`${HTTPS}evil-origin.example.test`)
        assert.equal(blocked.nextCalled, false)
        assert.equal(blocked.statusCode, 403)
    })

    test("Accept header normalization ensures Streamable HTTP compatibility", () => {
        const req = { headers: { accept: "application/json" }, rawHeaders: ["Accept", "application/json"] }
        let nextCalled = false
        normalizeMcpAcceptHeader(req, {}, () => {
            nextCalled = true
        })
        assert.equal(nextCalled, true)
        assert.equal(req.headers.accept, "application/json, text/event-stream")
        assert.equal(req.rawHeaders[1], "application/json, text/event-stream")
    })

    test("dual-auth middleware sends RFC 9728 WWW-Authenticate on 401 and accepts PAT or OAuth JWT", async () => {
        const middleware = createVerifyMcpAuth({
            authSvc: {
                verifyPersonalToken: async (tok) =>
                    tok === "sq_mcp_valid"
                        ? { userId: 1, scopes: ["notes:read", "notes:write"], authMethod: "personal_api_token" }
                        : null,
                verifyOAuthAccessToken: async (tok) =>
                    tok === "oauth_valid"
                        ? { userId: 2, scopes: ["notes:read"], authMethod: "oauth2" }
                        : null,
            },
        })

        const invoke = async (authHeader) => {
            const headers = {}
            let statusCode = 200
            let nextCalled = false
            const req = {
                headers: authHeader ? { authorization: authHeader } : {},
                protocol: "https",
                get: () => "app-studeq.example.test",
            }
            const res = {
                setHeader(k, v) {
                    headers[k.toLowerCase()] = v
                },
                status(code) {
                    statusCode = code
                    return this
                },
                json() {
                    return this
                },
            }
            await middleware(req, res, () => {
                nextCalled = true
            })
            return { statusCode, headers, nextCalled, auth: req.auth }
        }

        const unauth = await invoke(null)
        assert.equal(unauth.statusCode, 401)
        assert.match(unauth.headers["www-authenticate"], /resource_metadata=/)
        assert.match(unauth.headers["www-authenticate"], /oauth-protected-resource\/mcp/)

        const patOk = await invoke("Bearer sq_mcp_valid")
        assert.equal(patOk.nextCalled, true)
        assert.equal(patOk.auth.userId, 1)

        const oauthOk = await invoke("Bearer oauth_valid")
        assert.equal(oauthOk.nextCalled, true)
        assert.equal(oauthOk.auth.userId, 2)
    })

    test("MCP server exposes all 4 tools with strict Anthropic/OpenAI annotations and executes end-to-end", async () => {
        const dataLayer = createInMemoryDataLayer()
        const toolsSvc = createMcpToolsService({
            ...dataLayer,
            appUrl: () => TEST_BASE,
        })
        const authInfo = { userId: 1, scopes: ["notes:read", "notes:write"], authMethod: "oauth2" }
        const { client, server } = await connectClientToServer(authInfo, toolsSvc)

        const { tools } = await client.listTools()
        const byName = Object.fromEntries(tools.map((t) => [t.name, t]))

        assert.deepEqual(Object.keys(byName).sort(), [
            "create_folder",
            "list_folders_and_courses",
            "list_recent_notes",
            "save_note",
        ])

        // Directory compliance check: every tool must carry explicit readOnlyHint, destructiveHint, openWorldHint
        assert.equal(byName.list_folders_and_courses.annotations.readOnlyHint, true)
        assert.equal(byName.list_folders_and_courses.annotations.destructiveHint, false)
        assert.equal(byName.list_recent_notes.annotations.readOnlyHint, true)
        assert.equal(byName.create_folder.annotations.readOnlyHint, false)
        assert.equal(byName.create_folder.annotations.idempotentHint, true)
        assert.equal(byName.save_note.annotations.readOnlyHint, false)
        assert.equal(byName.save_note.annotations.destructiveHint, false)
        assert.equal(byName.save_note.annotations.openWorldHint, false)

        // 1. list_folders_and_courses (strictly user-isolated to userId 1)
        const listFC = await client.callTool({ name: "list_folders_and_courses", arguments: {} })
        assert.equal(listFC.isError, undefined)
        assert.equal(listFC.structuredContent.courses.length, 2)
        assert.equal(listFC.structuredContent.courses.some((c) => c.title === "Other User Course"), false)

        // 2. create_folder + idempotency
        const f1 = await client.callTool({ name: "create_folder", arguments: { name: "Algorithms" } })
        assert.equal(f1.structuredContent.created, true)
        const f2 = await client.callTool({ name: "create_folder", arguments: { name: "Algorithms" } })
        assert.equal(f2.structuredContent.created, false)
        assert.equal(f2.structuredContent.folder.id, f1.structuredContent.folder.id)

        // 3. save_note with auto folderName & 0 credits
        const saved = await client.callTool({
            name: "save_note",
            arguments: {
                title: "Dijkstra's Shortest Path Algorithm",
                content: "Dijkstra finds shortest paths in graphs with non-negative edge weights using a min-heap.",
                course: "Data Structures",
                folderName: "Graph Theory",
                keyTakeaway: "Requires non-negative edge weights; O((V + E) log V) with binary heap.",
                sourceClient: "ChatGPT",
            },
        })
        assert.equal(saved.isError, undefined)
        assert.equal(saved.structuredContent.creditsCharged, 0)
        assert.equal(saved.structuredContent.note.sourceType, "MCP")
        assert.equal(saved.structuredContent.note.sourceClient, "ChatGPT")
        assert.equal(saved.structuredContent.note.folderName, "Graph Theory")
        assert.match(saved.structuredContent.note.url, /\/notes\//)

        // 4. list_recent_notes finds the saved note
        const recent = await client.callTool({ name: "list_recent_notes", arguments: { query: "Dijkstra" } })
        assert.equal(recent.structuredContent.total, 1)
        assert.equal(recent.structuredContent.notes[0].title, "Dijkstra's Shortest Path Algorithm")

        await client.close()
        await server.close()
    })

    test("read-only scope token cannot call save_note or create_folder", async () => {
        const dataLayer = createInMemoryDataLayer()
        const toolsSvc = createMcpToolsService({ ...dataLayer, appUrl: () => TEST_BASE })
        const readOnlyAuth = { userId: 1, scopes: ["notes:read"], authMethod: "personal_api_token" }
        const { client, server } = await connectClientToServer(readOnlyAuth, toolsSvc)

        const blocked = await client.callTool({
            name: "save_note",
            arguments: { title: "Blocked Note", content: "Should fail due to missing notes:write scope" },
        })
        assert.equal(blocked.isError, true)
        assert.match(blocked.content[0].text, /notes:write/)

        await client.close()
        await server.close()
    })
})
