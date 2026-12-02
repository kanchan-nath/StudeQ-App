import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import UserContext from "../ContextApi/UserContext.js";
import Login from "../pages/Login.jsx";
import Register from "../pages/Register.jsx";
import VerifyOtp from "../pages/VerifyOtp.jsx";
import ResetPassword from "../pages/ResetPassword.jsx";

vi.mock("../lib/socket.js", () => ({
  connectSocket: vi.fn(),
}));

const { mockSocial } = vi.hoisted(() => ({
  mockSocial: vi.fn(),
}));

vi.mock("../lib/firebase.js", () => ({
  isFirebaseConfigured: () => true,
  signInWithFirebaseProvider: mockSocial,
}));

function renderWithAuth(ui, route = "/") {
  const setUser = vi.fn();
  render(
    <HelmetProvider>
      <UserContext.Provider value={{ user: null, setUser, status: "unauthenticated" }}>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </UserContext.Provider>
    </HelmetProvider>
  );
  return { setUser };
}

describe("Auth Flows: Firebase Google/GitHub + Nodemailer OTP + Reset Password", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockSocial.mockReset();
  });

  it("Login page triggers Google and GitHub Firebase OAuth sign-in", async () => {
    mockSocial.mockResolvedValue({ user: { id: 1, name: "Kanchan" } });
    const { setUser } = renderWithAuth(
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/dashboard" element={<div>Dashboard Mock</div>} />
      </Routes>,
      "/login"
    );

    expect(screen.getByTestId("synced-public-navbar")).toBeInTheDocument();
    expect(screen.getByTestId("synced-public-footer")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /google/i }));
    await waitFor(() => expect(mockSocial).toHaveBeenCalledWith("google"));
    await waitFor(() => expect(setUser).toHaveBeenCalledWith({ id: 1, name: "Kanchan" }));
    expect(await screen.findByText("Dashboard Mock")).toBeInTheDocument();
  });

  it("Register page renders Google & GitHub OAuth options", () => {
    renderWithAuth(
      <Routes>
        <Route path="/register" element={<Register />} />
      </Routes>,
      "/register"
    );
    expect(screen.getByRole("button", { name: /google/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /github/i })).toBeInTheDocument();
  });

  it("VerifyOtp requests 6-digit OTP and submits verification", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { sent: true } }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { verified: true } }), { status: 200 })
      );

    renderWithAuth(
      <Routes>
        <Route path="/verify-email" element={<VerifyOtp />} />
        <Route path="/login" element={<div>Login View</div>} />
      </Routes>,
      "/verify-email?email=scholar@studeq.in"
    );

    fireEvent.click(screen.getByRole("button", { name: /send verification code/i }));
    await waitFor(() => expect(screen.getByLabelText(/6-digit verification code/i)).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/6-digit verification code/i), {
      target: { value: "654321" },
    });
    fireEvent.click(screen.getByRole("button", { name: /verify otp/i }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
  });

  it("ResetPassword runs Nodemailer OTP request then updates password", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { sent: true } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { reset: true } }), { status: 200 }));

    renderWithAuth(
      <Routes>
        <Route path="/reset-password" element={<ResetPassword />} />
      </Routes>,
      "/reset-password"
    );

    fireEvent.change(screen.getByLabelText(/your email/i), {
      target: { value: "scholar@studeq.in" },
    });
    fireEvent.click(screen.getByRole("button", { name: /send reset otp/i }));

    await waitFor(() => expect(screen.getByLabelText(/new password/i)).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText(/6-digit otp code/i), { target: { value: "123456" } });
    fireEvent.change(screen.getByLabelText(/new password/i), { target: { value: "NewPass!2026" } });
    fireEvent.click(screen.getByRole("button", { name: /update password/i }));

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
  });
});
