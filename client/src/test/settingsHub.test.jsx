import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "../App.jsx";
import LoaderProvider from "../ContextApi/LoaderProvider.jsx";
import UserContext from "../ContextApi/UserContext.js";

function renderSettingsAt(route, userOverrides = {}) {
  const user = {
    id: 1,
    name: "Kanchan Nath",
    email: "kanchan@studeq.in",
    emailVerified: true,
    planId: "free",
    referralCode: "STQ-KANCH1",
    country: "IN",
    preferredCurrency: "INR",
    isTrial: false,
    ...userOverrides,
  };
  return render(
    <LoaderProvider>
      <UserContext.Provider value={{ user, setUser: vi.fn(), loading: false, status: "success" }}>
        <MemoryRouter initialEntries={[route]}>
          <App />
        </MemoryRouter>
      </UserContext.Provider>
    </LoaderProvider>
  );
}

describe("Settings Hub: Profile, AI Credits, Two-Sided Referrals & USD/INR Billing", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        const u = String(url);
        if (u.includes("/api/billing/credits/ledger")) {
          return {
            ok: true,
            json: async () => ({
              data: {
                transactions: [
                  {
                    id: 101,
                    delta: 50,
                    bucket: "welcome",
                    reason: "welcome_bonus",
                    balanceAfter: 65,
                    createdAt: "2026-12-13T00:00:00Z",
                  },
                  {
                    id: 102,
                    delta: -6,
                    bucket: "daily",
                    reason: "quiz_generate",
                    balanceAfter: 59,
                    createdAt: "2026-12-13T01:00:00Z",
                  },
                ],
              },
            }),
          };
        }
        if (u.includes("/api/billing/credits")) {
          return {
            ok: true,
            json: async () => ({
              data: {
                planId: "free",
                dailyLimit: 15,
                dailyUsed: 6,
                dailyRemaining: 9,
                bonusCredits: 50,
                totalCredits: 59,
                referralCode: "STQ-KANCH1",
                buckets: { welcome: 50, referral: 0, planRollover: 0, planMonthly: 0, topup: 0 },
              },
            }),
          };
        }
        if (u.includes("/api/billing/referral/me")) {
          return {
            ok: true,
            json: async () => ({
              data: {
                referralCode: "STQ-KANCH1",
                stats: {
                  totalInvited: 1,
                  rewardedTotal: 1,
                  rewardedThisMonth: 1,
                  monthlyRewardCap: 10,
                  totalCreditsEarned: 100,
                },
                referredBy: {
                  name: "Aarav Sharma",
                  avatarInitials: "AS",
                  status: "rewarded",
                  referralCodeUsed: "STQ-AARAV9",
                  creditsReceived: 100,
                },
                invitedPeers: [
                  {
                    id: 7,
                    name: "Priya Sen",
                    avatarInitials: "PS",
                    joinedAt: "2026-12-12T10:00:00Z",
                    status: "rewarded",
                    creditsEarned: 100,
                  },
                ],
              },
            }),
          };
        }
        return {
          ok: true,
          json: async () => ({ data: {} }),
        };
      })
    );
  });

  it("renders all 7 settings tabs and displays live AI Credit balance & ledger", async () => {
    renderSettingsAt("/settings/credits");

    expect(await screen.findByText(/Profile & Workspace Settings/i)).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Profile/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Account & Security/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /AI Credits & Ledger/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Referrals & Rewards/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Billing & Credit Chart/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Study Preferences/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Data & Privacy/i })).toBeInTheDocument();

    expect(await screen.findByText(/welcome_bonus/i)).toBeInTheDocument();
    expect(screen.getByText(/quiz_generate/i)).toBeInTheDocument();
    expect(screen.getByText(/Unused daily credits expire at 00:00 UTC/i)).toBeInTheDocument();
  });

  it("renders two-sided Referral History with Name + Avatar Initials only (strictly zero email)", async () => {
    renderSettingsAt("/settings/referrals");

    expect(await screen.findByText(/Give \+100 Credits, Get \+100 Credits/i)).toBeInTheDocument();
    expect(await screen.findByText("Priya Sen")).toBeInTheDocument();
    expect(screen.getByText("Aarav Sharma")).toBeInTheDocument();
    expect(screen.getByText("PS")).toBeInTheDocument();
    expect(screen.queryByText(/priya@|aarav@/i)).not.toBeInTheDocument();
  });

  it("switches Billing between INR and USD, applies SCHOLAR20, and shows Top-Up Packs & Feature Credit Chart", async () => {
    renderSettingsAt("/settings/billing");

    expect(await screen.findByRole("heading", { name: /Student Pro/i })).toBeInTheDocument();
    expect(screen.getByText(/₹249/)).toBeInTheDocument();
    expect(screen.getByText(/Exam Cram Pack/i)).toBeInTheDocument();
    expect(screen.getByText(/Semester Booster/i)).toBeInTheDocument();
    expect(screen.getByText(/Feature-to-Credit Cost Chart/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /USD \(\$\)/i }));
    expect(screen.getByText(/\$7\.99/)).toBeInTheDocument();
    expect(screen.getByText(/\$3\.99/)).toBeInTheDocument();

    const promo = screen.getByPlaceholderText(/Try SCHOLAR20/i);
    fireEvent.change(promo, { target: { value: "SCHOLAR20" } });
    expect(screen.getByText(/20% OFF Applied/i)).toBeInTheDocument();
  });
});
