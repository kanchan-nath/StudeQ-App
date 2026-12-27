import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import ProtectedRoute from "../components/ProtectedRoute.jsx";
import UserContext from "../ContextApi/UserContext.js";
import {
  setAuthTokens,
  getAccessToken,
  getRefreshToken,
  clearAuthTokens,
} from "../lib/api.js";

describe("Persistent 90-day session & OAuth consent redirect preservation", () => {
  beforeEach(() => {
    clearAuthTokens();
    localStorage.clear();
    sessionStorage.clear();
  });

  it("persists both access and refresh tokens in localStorage and clears them on logout", () => {
    setAuthTokens({
      accessToken: "acc_test_123",
      refreshToken: "ref_test_456",
    });

    expect(getAccessToken()).toBe("acc_test_123");
    expect(getRefreshToken()).toBe("ref_test_456");
    expect(localStorage.getItem("studeq_access_token")).toBe("acc_test_123");
    expect(localStorage.getItem("studeq_refresh_token")).toBe("ref_test_456");

    clearAuthTokens();
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    expect(localStorage.getItem("studeq_access_token")).toBeNull();
    expect(localStorage.getItem("studeq_refresh_token")).toBeNull();
  });

  it("preserves /oauth/consent query parameters in post-login redirect when unauthenticated", async () => {
    const consentPath =
      "/oauth/consent?client_id=sq_oauth_1&redirect_uri=https%3A%2F%2Fchatgpt.com%2Fconnector_platform_oauth_redirect&state=abc123";

    render(
      <UserContext.Provider value={{ user: null, setUser: vi.fn(), loading: false, status: "unauthenticated" }}>
        <MemoryRouter initialEntries={[consentPath]}>
          <Routes>
            <Route path="/oauth/consent" element={<ProtectedRoute component={<div>Consent</div>} />} />
            <Route path="/login" element={<div>Login Page</div>} />
          </Routes>
        </MemoryRouter>
      </UserContext.Provider>
    );

    await waitFor(() => {
      expect(sessionStorage.getItem("studeq_post_login_redirect")).toBe(consentPath);
    });
  });
});
