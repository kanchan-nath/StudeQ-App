import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"
import defaultMcpToolsService from "./mcpToolsService.js"

const hasScope = (authInfo, requiredScope) => {
    const scopes = Array.isArray(authInfo?.scopes) ? authInfo.scopes : []
    return scopes.includes(requiredScope)
}

const textAndStructured = (payload) => ({
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
})

const scopeError = (requiredScope) => ({
    content: [{ type: "text", text: `Insufficient scope: requires '${requiredScope}'.` }],
    isError: true,
})

export const createStudeQMcpServer = ({ authInfo, toolsSvc = defaultMcpToolsService } = {}) => {
    const server = new McpServer({
        name: "studeq-mcp",
        version: "2.8.0",
    })

    server.registerTool(
        "list_folders_and_courses",
        {
            title: "List StudeQ Folders & Courses",
            description:
                "Lists the authenticated student's existing StudeQ note folders and courses. Call this before save_note when organizing a saved AI answer into an existing folder or course.",
            inputSchema: z.object({}),
            outputSchema: z.object({
                folders: z.array(
                    z.object({
                        id: z.string(),
                        name: z.string(),
                        color: z.string(),
                        parentId: z.string().nullable(),
                    })
                ),
                courses: z.array(
                    z.object({
                        id: z.string(),
                        title: z.string(),
                        code: z.string(),
                        color: z.string(),
                    })
                ),
            }),
            annotations: {
                title: "List StudeQ Folders & Courses",
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
            },
        },
        async (_args, extra) => {
            const auth = extra?.authInfo || authInfo
            if (!auth?.userId) {
                return { content: [{ type: "text", text: "Authentication required." }], isError: true }
            }
            if (!hasScope(auth, "notes:read")) {
                return scopeError("notes:read")
            }
            const result = await toolsSvc.listFoldersAndCourses({ userId: auth.userId })
            return textAndStructured(result)
        }
    )

    server.registerTool(
        "create_folder",
        {
            title: "Create StudeQ Folder",
            description:
                "Creates a new folder in the student's StudeQ Notes workspace. Idempotent: if a folder with the same name and parent already exists, returns the existing folder.",
            inputSchema: z.object({
                name: z.string().trim().min(1).max(60).describe("Folder display name (1-60 chars)"),
                color: z
                    .string()
                    .regex(/^#[0-9a-fA-F]{6}$/)
                    .optional()
                    .describe("Optional hex color like #7c3aed"),
                parentId: z.string().trim().optional().describe("Optional parent MongoDB folder ID"),
            }),
            outputSchema: z.object({
                created: z.boolean(),
                folder: z.object({
                    id: z.string(),
                    name: z.string(),
                    color: z.string(),
                    parentId: z.string().nullable(),
                }),
            }),
            annotations: {
                title: "Create StudeQ Folder",
                readOnlyHint: false,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
            },
        },
        async (args, extra) => {
            const auth = extra?.authInfo || authInfo
            if (!auth?.userId) {
                return { content: [{ type: "text", text: "Authentication required." }], isError: true }
            }
            if (!hasScope(auth, "notes:write")) {
                return scopeError("notes:write")
            }
            try {
                const result = await toolsSvc.createFolder({
                    userId: auth.userId,
                    name: args.name,
                    color: args.color,
                    parentId: args.parentId || null,
                })
                return textAndStructured(result)
            } catch (err) {
                return { content: [{ type: "text", text: `Error: ${err.message}` }], isError: true }
            }
        }
    )

    server.registerTool(
        "save_note",
        {
            title: "Save Note to StudeQ",
            description:
                "Saves an AI-generated explanation, summary, or study note directly into the student's StudeQ Notes library (0 credits charged). Can optionally assign a course, an existing folderId, or auto-create a folder by folderName.",
            inputSchema: z.object({
                title: z.string().trim().min(1).max(200).describe("Clear note title"),
                content: z.string().trim().min(1).max(50000).describe("Main note body in Markdown or plain text"),
                summary: z.string().trim().max(1000).optional().describe("Short 1-2 sentence summary"),
                course: z.string().trim().max(120).optional().describe("Course or subject name, e.g. 'Biology' or 'DSA'"),
                folderId: z.string().trim().optional().describe("Existing StudeQ folder ID"),
                folderName: z
                    .string()
                    .trim()
                    .max(60)
                    .optional()
                    .describe("Folder name to place the note in (auto-created if it does not exist)"),
                keyTakeaway: z.string().trim().max(600).optional().describe("Single key takeaway sentence"),
                cues: z.array(z.string().trim().min(1).max(200)).max(20).optional().describe("Optional Cornell cue questions"),
                sections: z
                    .array(
                        z.object({
                            heading: z.string().trim().min(1).max(150),
                            body: z.string().trim().min(1).max(10000),
                            highlight: z.string().trim().max(500).optional(),
                        })
                    )
                    .max(30)
                    .optional()
                    .describe("Optional structured note sections"),
                sourceClient: z
                    .string()
                    .trim()
                    .max(80)
                    .optional()
                    .describe("Name of the AI client saving the note, e.g. 'ChatGPT' or 'Claude'"),
                sourceUrl: z.string().trim().max(500).optional().describe("Optional reference URL if applicable"),
            }),
            outputSchema: z.object({
                note: z.object({
                    id: z.string(),
                    title: z.string(),
                    course: z.string(),
                    folderId: z.string().nullable(),
                    folderName: z.string().nullable(),
                    sourceType: z.string(),
                    sourceClient: z.string(),
                    url: z.string(),
                    createdAt: z.string(),
                }),
                creditsCharged: z.number(),
            }),
            annotations: {
                title: "Save Note to StudeQ",
                readOnlyHint: false,
                destructiveHint: false,
                idempotentHint: false,
                openWorldHint: false,
            },
        },
        async (args, extra) => {
            const auth = extra?.authInfo || authInfo
            if (!auth?.userId) {
                return { content: [{ type: "text", text: "Authentication required." }], isError: true }
            }
            if (!hasScope(auth, "notes:write")) {
                return scopeError("notes:write")
            }
            try {
                const result = await toolsSvc.saveNote({
                    userId: auth.userId,
                    ...args,
                })
                return textAndStructured(result)
            } catch (err) {
                return { content: [{ type: "text", text: `Error: ${err.message}` }], isError: true }
            }
        }
    )

    server.registerTool(
        "list_recent_notes",
        {
            title: "List Recent StudeQ Notes",
            description:
                "Lists or searches the student's recent StudeQ notes (read-only) to avoid duplicate saves or check what has already been saved.",
            inputSchema: z.object({
                limit: z.coerce.number().int().min(1).max(20).optional().describe("Max notes to return (1-20, default 10)"),
                course: z.string().trim().max(120).optional().describe("Optional course filter"),
                folderId: z.string().trim().optional().describe("Optional folder ID filter"),
                query: z.string().trim().max(200).optional().describe("Optional keyword search across title, summary, content"),
            }),
            outputSchema: z.object({
                total: z.number(),
                notes: z.array(
                    z.object({
                        id: z.string(),
                        title: z.string(),
                        course: z.string(),
                        folderId: z.string().nullable(),
                        sourceType: z.string(),
                        summary: z.string(),
                        url: z.string(),
                        updatedAt: z.string(),
                    })
                ),
            }),
            annotations: {
                title: "List Recent StudeQ Notes",
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
            },
        },
        async (args, extra) => {
            const auth = extra?.authInfo || authInfo
            if (!auth?.userId) {
                return { content: [{ type: "text", text: "Authentication required." }], isError: true }
            }
            if (!hasScope(auth, "notes:read")) {
                return scopeError("notes:read")
            }
            try {
                const result = await toolsSvc.listRecentNotes({
                    userId: auth.userId,
                    ...args,
                })
                return textAndStructured(result)
            } catch (err) {
                return { content: [{ type: "text", text: `Error: ${err.message}` }], isError: true }
            }
        }
    )

    return server
}
