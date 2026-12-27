import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import McpIntegrationsSection from "../McpIntegrationsSection.jsx";
import * as mcpApi from "../../../lib/mcpApi.js";

vi.mock("../../../lib/mcpApi.js", () => ({
  listMcpTokens: vi.fn(),
  createMcpToken: vi.fn(),
  revokeMcpToken: vi.fn(),
}));

describe("McpIntegrationsSection", () => {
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

  it("renders MCP endpoint URL and existing tokens", async () => {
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
});
