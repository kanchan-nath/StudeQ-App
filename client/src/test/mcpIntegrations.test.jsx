import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import McpIntegrationsSection from "../components/settings/McpIntegrationsSection.jsx";
import OAuthConsentPage from "../pages/workspace/OAuthConsentPage.jsx";
import * as mcpApi from "../lib/mcpApi.js";

vi.mock("../lib/mcpApi.js", () => ({
  listMcpTokens: vi.fn(),
  createMcpToken: vi.fn(),
  revokeMcpToken: vi.fn(),
  getOAuthClientInfo: vi.fn(),
  submitOAuthDecision: vi.fn(),
}));

describe("Phase 3: MCP Integrations Settings & OAuth Consent UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mcpApi.listMcpTokens.mockResolvedValue({
      mcpEndpoint: "https://app-studeq.example.test/mcp",
      tokens: [
        {
          id: "tok-1",
          name: "Existing Claude Desktop",
          tokenPrefix: "sq_mcp_abc12345",
          scopes: ["notes:read", "notes:write"],
          lastUsedAt: null,
        },
      ],
    });
  });

  it("renders MCP endpoint URL and existing Personal API Tokens", async () => {
    render(<McpIntegrationsSection />);
    await waitFor(() => {
      expect(screen.getByTestId("mcp-endpoint-url").textContent).toBe(
        "https://app-studeq.example.test/mcp"
      );
    });
    expect(screen.getByText("Existing Claude Desktop")).toBeTruthy();
  });

  it("generates a Personal API Token, reveals it once, and supports revocation", async () => {
    mcpApi.createMcpToken.mockResolvedValue({
      token: "sq_mcp_generated_secret_value_12345",
      tokenMeta: {
        id: "tok-2",
        name: "Cursor Laptop",
        tokenPrefix: "sq_mcp_generate",
        scopes: ["notes:read", "notes:write"],
        lastUsedAt: null,
      },
    });
    mcpApi.revokeMcpToken.mockResolvedValue({ id: "tok-2", revoked: true });

    render(<McpIntegrationsSection />);
    await waitFor(() => {
      expect(screen.getByText("Existing Claude Desktop")).toBeTruthy();
    });

    const input = screen.getByPlaceholderText(/Token label/i);
    fireEvent.change(input, { target: { value: "Cursor Laptop" } });
    fireEvent.click(screen.getByRole("button", { name: /Generate Token/i }));

    await waitFor(() => {
      expect(screen.getByTestId("new-mcp-token-banner")).toBeTruthy();
    });
    expect(screen.getByText("sq_mcp_generated_secret_value_12345")).toBeTruthy();
    expect(screen.getByText("Cursor Laptop")).toBeTruthy();

    const revokeButtons = screen.getAllByRole("button", { name: /Revoke/i });
    fireEvent.click(revokeButtons[0]);

    await waitFor(() => {
      expect(mcpApi.revokeMcpToken).toHaveBeenCalledWith("tok-2");
    });
  });

  it("renders OAuth consent details and submits user approval", async () => {
    mcpApi.getOAuthClientInfo.mockResolvedValue({
      clientId: "sq_oauth_123",
      clientName: "ChatGPT Connector",
      redirectUri: "https://chatgpt.com/connector_platform_oauth_redirect",
      redirectHost: "chatgpt.com",
      scopes: ["notes:read", "notes:write"],
    });
    mcpApi.submitOAuthDecision.mockResolvedValue({
      approved: true,
      redirectUrl: "",
    });

    render(
      <MemoryRouter
        initialEntries={[
          "/oauth/consent?client_id=sq_oauth_123&redirect_uri=https%3A%2F%2Fchatgpt.com%2Fconnector_platform_oauth_redirect&response_type=code&code_challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code_challenge_method=S256&scope=notes%3Aread+notes%3Awrite",
        ]}
      >
        <OAuthConsentPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("ChatGPT Connector")).toBeTruthy();
    });
    expect(screen.getByText("chatgpt.com")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Approve & Connect/i }));
    await waitFor(() => {
      expect(mcpApi.submitOAuthDecision).toHaveBeenCalledWith(
        expect.objectContaining({
          client_id: "sq_oauth_123",
          decision: "approve",
        })
      );
    });
  });
});
