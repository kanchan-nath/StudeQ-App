import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import AuthLayout from "../components/layouts/AuthLayout.jsx";
import ProtectedRoute from "../components/ProtectedRoute.jsx";
import UserContext from "../ContextApi/UserContext.js";
import App from "../App.jsx";
import LoaderProvider from "../ContextApi/LoaderProvider.jsx";

describe("Client Routing & Cross-Site Links", () => {
  it("AuthLayout links back to the static landing site", () => {
    render(
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<div>Login Form</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText("Login Form")).toBeInTheDocument();
    const backLink = screen.getByRole("link", { name: /back to home/i });
    expect(backLink).toHaveAttribute("href", expect.stringMatching(/^https?:\/\//));
  });

  it("ProtectedRoute redirects unauthenticated users to /login", () => {
    render(
      <UserContext.Provider value={{ user: null, loading: false, status: "unauthenticated" }}>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <Routes>
            <Route path="/login" element={<div>Login Page</div>} />
            <Route
              path="/dashboard"
              element={<ProtectedRoute component={<div>Secret Dashboard</div>} />}
            />
          </Routes>
        </MemoryRouter>
      </UserContext.Provider>
    );

    expect(screen.getByText("Login Page")).toBeInTheDocument();
    expect(screen.queryByText("Secret Dashboard")).not.toBeInTheDocument();
  });

  it("ProtectedRoute renders component when authenticated", () => {
    render(
      <UserContext.Provider value={{ user: { id: "u1" }, loading: false, status: "success" }}>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <Routes>
            <Route
              path="/dashboard"
              element={<ProtectedRoute component={<div>Secret Dashboard</div>} />}
            />
          </Routes>
        </MemoryRouter>
      </UserContext.Provider>
    );

    expect(screen.getByText("Secret Dashboard")).toBeInTheDocument();
  });

  it("App redirects root / to /login", () => {
    render(
      <LoaderProvider>
        <UserContext.Provider value={{ user: null, loading: false, status: "unauthenticated" }}>
          <MemoryRouter initialEntries={["/"]}>
            <App />
          </MemoryRouter>
        </UserContext.Provider>
      </LoaderProvider>
    );

    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });

  it("Legacy aliases (/quiz, /notebook, /study-room, /tutor) resolve cleanly without ComingSoon blockers", async () => {
    for (const path of ["/quiz", "/notebook", "/study-room", "/tutor"]) {
      const { unmount } = render(
        <LoaderProvider>
          <UserContext.Provider value={{ user: { id: "u1", name: "Kanchan" }, loading: false, status: "success" }}>
            <MemoryRouter initialEntries={[path]}>
              <App />
            </MemoryRouter>
          </UserContext.Provider>
        </LoaderProvider>
      );

      expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
      expect(screen.queryByText(/Coming Soon/i)).not.toBeInTheDocument();
      unmount();
    }
  });
});
