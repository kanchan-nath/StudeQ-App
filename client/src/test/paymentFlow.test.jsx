import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "../App.jsx";
import LoaderProvider from "../ContextApi/LoaderProvider.jsx";
import UserContext from "../ContextApi/UserContext.js";

function renderBilling(userOverrides = {}) {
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
        <MemoryRouter initialEntries={["/settings/billing"]}>
          <App />
        </MemoryRouter>
      </UserContext.Provider>
    </LoaderProvider>
  );
}

describe("Payment System UX: Razorpay INR + 18% GST, USD Coming Soon & Receipts", () => {
  beforeEach(() => {
    localStorage.clear();
    delete window.Razorpay;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        const u = String(url);
        if (u.includes("/api/billing/plans")) {
          return {
            ok: true,
            json: async () => ({
              data: {
                gstRatePercent: 18,
                razorpayMode: "test",
                paypalEnabled: false,
              },
            }),
          };
        }
        if (u.includes("/api/billing/payments")) {
          return {
            ok: true,
            json: async () => ({
              data: {
                payments: [
                  {
                    id: 1,
                    provider: "razorpay",
                    providerOrderId: "order_rzp_hist1",
                    receiptNumber: "STQ-20261213-1-ABC",
                    itemType: "topup",
                    packId: "cram_300",
                    billingCycle: "one_time",
                    currency: "INR",
                    subtotal: 149,
                    taxRatePercent: 18,
                    tax: 26.82,
                    total: 175.82,
                    status: "fulfilled",
                    createdAt: "2026-12-13T10:00:00Z",
                  },
                ],
              },
            }),
          };
        }
        if (u.includes("/api/billing/orders")) {
          return {
            ok: true,
            json: async () => ({
              data: {
                orderId: "order_rzp_live1",
                receiptNumber: "STQ-20261213-1-XYZ",
                provider: "razorpay",
                keyId: "rzp_test_demo",
                planId: "pro",
                planName: "Student Pro",
                billingCycle: "monthly",
                currency: "INR",
                gstRatePercent: 18,
                totalInr: 293.82,
                amountPaise: 29382,
              },
            }),
          };
        }
        if (u.includes("/api/billing/verify")) {
          return {
            ok: true,
            json: async () => ({
              data: {
                alreadyFulfilled: false,
                receipt: { receiptNumber: "STQ-20261213-1-XYZ", status: "fulfilled" },
              },
            }),
          };
        }
        return { ok: true, json: async () => ({ data: {} }) };
      })
    );
  });

  it("shows +18% GST tax-exclusive breakdown, Razorpay Test Mode badge, and Payment History receipts", async () => {
    renderBilling();

    expect(await screen.findByText(/Razorpay Test Mode · \+18% GST/i)).toBeInTheDocument();
    expect(screen.getByText(/₹293\.82/)).toBeInTheDocument();
    expect(await screen.findByText("STQ-20261213-1-ABC")).toBeInTheDocument();
    expect(screen.getByText(/fulfilled/i)).toBeInTheDocument();
  });

  it("opens USD Payments Coming Soon modal when USD is selected and switches cleanly back to INR", async () => {
    renderBilling();

    expect(await screen.findByRole("heading", { name: /Student Pro/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /USD \(\$\)/i }));
    expect(screen.getByText(/PayPal USD · Coming Soon/i)).toBeInTheDocument();

    const payUsdButtons = screen.getAllByRole("button", { name: /Pay in USD \(Coming Soon\)/i });
    fireEvent.click(payUsdButtons[0]);

    expect(await screen.findByRole("dialog", { name: /USD Payments Coming Soon/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Switch to INR \(Razorpay\)/i }));

    expect(screen.queryByRole("dialog", { name: /USD Payments Coming Soon/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Razorpay Test Mode · \+18% GST/i)).toBeInTheDocument();
  });

  it("completes INR Razorpay Checkout modal flow and verifies signature with backend", async () => {
    window.Razorpay = function MockRazorpay(opts) {
      this.on = vi.fn();
      this.open = () => {
        opts.handler({
          razorpay_order_id: opts.order_id,
          razorpay_payment_id: "pay_rzp_mock_999",
          razorpay_signature: "sig_mock_valid",
        });
      };
    };

    renderBilling();

    const upgradeBtn = await screen.findByRole("button", { name: /Upgrade to Student Pro/i });
    fireEvent.click(upgradeBtn);

    expect(await screen.findByText(/Payment confirmed \(STQ-20261213-1-XYZ/i)).toBeInTheDocument();
  });
});
