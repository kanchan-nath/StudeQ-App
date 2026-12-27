import { z } from "zod"

export const VALID_MCP_SCOPES = ["notes:read", "notes:write"]
export const VALID_OAUTH_SCOPES = ["notes:read", "notes:write", "offline_access"]

export const createMcpTokenSchema = z.object({
    name: z.string().trim().min(1, "Token name is required").max(80, "Token name must be 80 characters or fewer"),
    scopes: z
        .array(z.enum(["notes:read", "notes:write"]))
        .min(1, "At least one scope is required")
        .optional()
        .default(["notes:read", "notes:write"]),
    expiresInDays: z.coerce.number().int().min(1).max(365).nullable().optional().default(null),
})

export const oauthRegisterSchema = z.object({
    client_name: z.string().trim().min(1).max(120).optional().default("MCP Client"),
    redirect_uris: z.array(z.string().trim().min(1)).min(1, "At least one redirect_uri is required").max(10),
    grant_types: z
        .array(z.enum(["authorization_code", "refresh_token"]))
        .min(1)
        .optional()
        .default(["authorization_code", "refresh_token"]),
    response_types: z
        .array(z.enum(["code"]))
        .min(1)
        .optional()
        .default(["code"]),
    token_endpoint_auth_method: z.enum(["none"]).optional().default("none"),
    application_type: z.enum(["web", "native"]).optional().default("web"),
})

export const oauthAuthorizeQuerySchema = z.object({
    client_id: z.string().trim().min(1, "client_id is required"),
    redirect_uri: z.string().trim().min(1, "redirect_uri is required"),
    response_type: z.literal("code", { message: "response_type must be code" }),
    code_challenge: z.string().trim().min(43, "Invalid PKCE code_challenge").max(128),
    code_challenge_method: z.literal("S256", { message: "code_challenge_method must be S256" }),
    scope: z.string().trim().max(200).optional().default("notes:read notes:write"),
    state: z.string().max(4096).optional().default(""),
    resource: z.string().trim().max(512).optional().default(""),
})

export const oauthDecisionSchema = z.object({
    client_id: z.string().trim().min(1),
    redirect_uri: z.string().trim().min(1),
    code_challenge: z.string().trim().min(43).max(128),
    code_challenge_method: z.literal("S256"),
    scope: z.string().trim().max(200).optional().default("notes:read notes:write"),
    state: z.string().max(4096).optional().default(""),
    resource: z.string().trim().max(512).optional().default(""),
    decision: z.enum(["approve", "deny"]),
})

export const oauthTokenBodySchema = z.object({
    grant_type: z.enum(["authorization_code", "refresh_token"]),
    client_id: z.string().trim().min(1).optional(),
    code: z.string().trim().min(1).optional(),
    redirect_uri: z.string().trim().min(1).optional(),
    code_verifier: z.string().trim().min(43).max(128).optional(),
    refresh_token: z.string().trim().min(1).optional(),
    resource: z.string().trim().max(512).optional(),
})
