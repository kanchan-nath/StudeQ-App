import test from "node:test"
import assert from "node:assert/strict"
import crypto from "node:crypto"

process.env.NODE_ENV = "test"
process.env.POSTGRES_URL = process.env.POSTGRES_URL || "postgresql://test:test@localhost:5432/test"

const { computeIndiaCheckout, createPaymentGatewayAdapter } = await import(
    "../adapters/billing/paymentGateway.js"
)
const { createPayPalGatewayAdapter } = await import("../adapters/billing/paypalGateway.js")
const { createPaymentService } = await import("../services/paymentService.js")

function buildMockDb() {
    const orders = new Map()
    const webhooks = new Map()
    const grants = []
    const txs = []
    const users = new Map([
        [1, { id: 1, name: "Kanchan", planId: "free", bonusCredits: 50, country: "IN" }],
        [2, { id: 2, name: "Other User", planId: "free", bonusCredits: 50, country: "IN" }],
    ])
    const subscriptions = new Map()
    let nextOrderId = 1
    let nextGrantId = 1
    let nextTxId = 1

    const db = {
        _state: { orders, webhooks, grants, txs, users, subscriptions },
        paymentOrder: {
            findUnique: async ({ where }) => {
                for (const o of orders.values()) {
                    if (where.id && o.id === where.id) return o
                    if (where.idempotencyKey && o.idempotencyKey === where.idempotencyKey) return o
                    if (where.providerOrderId && o.providerOrderId === where.providerOrderId) return o
                    if (where.providerPaymentId && o.providerPaymentId === where.providerPaymentId) return o
                }
                return null
            },
            create: async ({ data }) => {
                const row = { id: nextOrderId++, createdAt: new Date(), ...data }
                orders.set(row.id, row)
                return row
            },
            update: async ({ where, data }) => {
                const row = orders.get(where.id)
                if (!row) throw new Error("Order not found")
                Object.assign(row, data)
                return row
            },
            updateMany: async ({ where, data }) => {
                let count = 0
                for (const row of orders.values()) {
                    if (where.id && row.id !== where.id) continue
                    if (where.providerOrderId && row.providerOrderId !== where.providerOrderId) continue
                    if (where.status?.notIn && where.status.notIn.includes(row.status)) continue
                    Object.assign(row, data)
                    count += 1
                }
                return { count }
            },
            findMany: async ({ where }) => {
                return Array.from(orders.values()).filter((o) => o.userId === where.userId)
            },
        },
        paymentWebhookEvent: {
            findUnique: async ({ where }) => webhooks.get(where.eventId) || null,
            create: async ({ data }) => {
                webhooks.set(data.eventId, data)
                return data
            },
            update: async ({ where, data }) => {
                const existing = webhooks.get(where.eventId) || {}
                Object.assign(existing, data)
                webhooks.set(where.eventId, existing)
                return existing
            },
        },
        creditGrant: {
            findMany: async ({ where }) =>
                grants.filter(
                    (g) =>
                        g.userId === where.userId &&
                        g.status === where.status &&
                        g.remainingAmount > 0 &&
                        where.sourceRef.in.includes(g.sourceRef)
                ),
            update: async ({ where, data }) => {
                const g = grants.find((x) => x.id === where.id)
                if (g) Object.assign(g, data)
                return g
            },
        },
        creditTransaction: {
            create: async ({ data }) => {
                const tx = { id: nextTxId++, createdAt: new Date(), ...data }
                txs.push(tx)
                return tx
            },
        },
        user: {
            findUnique: async ({ where }) => users.get(where.id) || null,
            update: async ({ where, data }) => {
                const u = users.get(where.id)
                Object.assign(u, data)
                return u
            },
        },
        subscription: {
            updateMany: async ({ where, data }) => {
                const s = subscriptions.get(where.userId)
                if (s) Object.assign(s, data)
                return { count: s ? 1 : 0 }
            },
        },
        _pushGrant: (g) => grants.push({ id: nextGrantId++, ...g }),
    }

    return db
}

test("1. Tax-Exclusive 18% GST calculation for INR (with & without SCHOLAR20) and 0% GST for USD", () => {
    const proInr = computeIndiaCheckout({
        planId: "pro",
        billingCycle: "monthly",
        currency: "INR",
    })
    assert.equal(proInr.provider, "razorpay")
    assert.equal(proInr.subtotalInr, 249)
    assert.equal(proInr.discountInr, 0)
    assert.equal(proInr.gstRatePercent, 18)
    assert.equal(proInr.gstInr, 44.82)
    assert.equal(proInr.totalInr, 293.82)
    assert.equal(proInr.amountPaise, 29382)

    const proInrCoupon = computeIndiaCheckout({
        planId: "pro",
        billingCycle: "monthly",
        currency: "INR",
        couponCode: "SCHOLAR20",
    })
    assert.equal(proInrCoupon.couponApplied, "SCHOLAR20")
    assert.equal(proInrCoupon.discountInr, 49.8)
    assert.equal(proInrCoupon.taxableInr, 199.2)
    assert.equal(proInrCoupon.gstInr, 35.86)
    assert.equal(proInrCoupon.totalInr, 235.06)
    assert.equal(proInrCoupon.amountPaise, 23506)

    const proUsd = computeIndiaCheckout({
        planId: "pro",
        billingCycle: "monthly",
        currency: "USD",
    })
    assert.equal(proUsd.provider, "paypal")
    assert.equal(proUsd.gstRatePercent, 0)
    assert.equal(proUsd.gstUsd, 0)
    assert.equal(proUsd.totalUsd, 7.99)
    assert.equal(proUsd.amountCents, 799)
})

test("2. Razorpay order idempotency, HMAC signature verification, replay guard & IDOR protection", async () => {
    process.env.RAZORPAY_KEY_ID = "rzp_test_unit_key"
    process.env.RAZORPAY_KEY_SECRET = "rzp_test_unit_secret"

    const db = buildMockDb()
    let rzpCreateCalls = 0
    let planGrantCalls = 0

    const mockRazorpay = {
        getKeyMode: () => "test",
        createOrder: async ({ amountPaise }) => {
            rzpCreateCalls += 1
            return { id: `order_test_${rzpCreateCalls}`, amount: amountPaise, currency: "INR" }
        },
        verifyCheckoutSignature: createPaymentGatewayAdapter().verifyCheckoutSignature,
    }

    const mockCreditSvc = {
        grantPlanCredits: async ({ userId, sourceRef }) => {
            planGrantCalls += 1
            db._pushGrant({
                userId,
                bucket: "plan_monthly",
                initialAmount: 600,
                remainingAmount: 600,
                status: "active",
                sourceRef,
            })
            db._state.users.get(userId).bonusCredits += 600
            return { granted: 600 }
        },
        getCreditBalance: async (u) => ({ planId: u.planId, totalCredits: u.bonusCredits }),
    }

    const mockB5Repo = {
        upsertOrderPending: async () => {},
        activateUserPlan: async ({ userId, planId }) => {
            const u = db._state.users.get(userId)
            u.planId = planId
            db._state.subscriptions.set(userId, { userId, planId, status: "active" })
            return { user: u, subscription: db._state.subscriptions.get(userId) }
        },
    }

    const mockCache = { del: async () => {}, delByPrefix: async () => {} }
    const svc = createPaymentService({
        db,
        razorpay: mockRazorpay,
        paypal: createPayPalGatewayAdapter(),
        creditSvc: mockCreditSvc,
        b5Repo: mockB5Repo,
        cache: mockCache,
    })

    const first = await svc.createCheckoutOrder({
        user: db._state.users.get(1),
        input: { planId: "pro", billingCycle: "monthly", currency: "INR" },
        idempotencyKey: "idem-pro-user1-001",
    })
    assert.equal(first.orderId, "order_test_1")
    assert.equal(first.totalInr, 293.82)
    assert.equal(rzpCreateCalls, 1)

    const reused = await svc.createCheckoutOrder({
        user: db._state.users.get(1),
        input: { planId: "pro", billingCycle: "monthly", currency: "INR" },
        idempotencyKey: "idem-pro-user1-001",
    })
    assert.equal(reused.reused, true)
    assert.equal(reused.orderId, "order_test_1")
    assert.equal(rzpCreateCalls, 1)

    const validSig = crypto
        .createHmac("sha256", "rzp_test_unit_secret")
        .update("order_test_1|pay_test_999")
        .digest("hex")

    await assert.rejects(
        () =>
            svc.verifyRazorpayPayment({
                user: db._state.users.get(1),
                razorpay_order_id: "order_test_1",
                razorpay_payment_id: "pay_test_999",
                razorpay_signature: "0000000000000000",
            }),
        /Invalid Razorpay payment signature/
    )

    await assert.rejects(
        () =>
            svc.verifyRazorpayPayment({
                user: db._state.users.get(2),
                razorpay_order_id: "order_test_1",
                razorpay_payment_id: "pay_test_999",
                razorpay_signature: validSig,
            }),
        /does not belong to your account/
    )

    const verified = await svc.verifyRazorpayPayment({
        user: db._state.users.get(1),
        razorpay_order_id: "order_test_1",
        razorpay_payment_id: "pay_test_999",
        razorpay_signature: validSig,
    })
    assert.equal(verified.alreadyFulfilled, false)
    assert.equal(planGrantCalls, 1)
    assert.equal(db._state.users.get(1).planId, "pro")

    const replay = await svc.verifyRazorpayPayment({
        user: db._state.users.get(1),
        razorpay_order_id: "order_test_1",
        razorpay_payment_id: "pay_test_999",
        razorpay_signature: validSig,
    })
    assert.equal(replay.alreadyFulfilled, true)
    assert.equal(planGrantCalls, 1)
})

test("3. Refund & chargeback webhook auto-revokes unspent credits and downgrades plan to Free", async () => {
    const db = buildMockDb()
    const svc = createPaymentService({
        db,
        razorpay: { getKeyMode: () => "test" },
        paypal: createPayPalGatewayAdapter(),
        creditSvc: {},
        b5Repo: {},
        cache: { del: async () => {}, delByPrefix: async () => {} },
    })

    await db.paymentOrder.create({
        data: {
            userId: 1,
            provider: "razorpay",
            providerOrderId: "order_refund_1",
            providerPaymentId: "pay_refund_1",
            idempotencyKey: "idem_refund_1",
            receiptNumber: "STQ-REF-1",
            itemType: "subscription",
            planId: "pro",
            billingCycle: "monthly",
            currency: "INR",
            subtotalMinor: 24900,
            discountMinor: 0,
            taxRatePercent: 18,
            taxMinor: 4482,
            totalMinor: 29382,
            status: "fulfilled",
        },
    })
    db._state.users.get(1).planId = "pro"
    db._state.users.get(1).bonusCredits = 470
    db._state.subscriptions.set(1, { userId: 1, planId: "pro", status: "active" })
    db._pushGrant({
        userId: 1,
        bucket: "plan_monthly",
        initialAmount: 600,
        remainingAmount: 420,
        status: "active",
        sourceRef: "pay_refund_1",
    })

    const res = await svc.processWebhookEvent({
        provider: "razorpay",
        eventId: "evt_refund_001",
        eventType: "refund.processed",
        payload: {
            refund: { entity: { id: "rfnd_1", payment_id: "pay_refund_1", notes: { reason: "customer_requested" } } },
        },
    })

    assert.equal(res.status, "processed")
    assert.equal(res.outcome.revokedCredits, 420)
    assert.equal(res.outcome.planDowngraded, true)
    assert.equal(db._state.users.get(1).planId, "free")
    assert.equal(db._state.users.get(1).bonusCredits, 50)
    assert.equal(db._state.txs.length, 1)
    assert.equal(db._state.txs[0].delta, -420)
    assert.equal(db._state.txs[0].reason, "payment_refund_revocation")

    const dup = await svc.processWebhookEvent({
        provider: "razorpay",
        eventId: "evt_refund_001",
        eventType: "refund.processed",
        payload: {},
    })
    assert.equal(dup.status, "duplicate_ignored")
})

test("4. PayPal USD feature flag blocks checkout when disabled and creates/captures when enabled", async () => {
    const db = buildMockDb()
    process.env.PAYPAL_ENABLED = "false"

    const svcDisabled = createPaymentService({
        db,
        razorpay: { getKeyMode: () => "test" },
        paypal: createPayPalGatewayAdapter(),
        creditSvc: { getCreditBalance: async () => ({ totalCredits: 50 }) },
        b5Repo: {},
        cache: { del: async () => {}, delByPrefix: async () => {} },
    })

    await assert.rejects(
        () =>
            svcDisabled.createCheckoutOrder({
                user: db._state.users.get(1),
                input: { planId: "pro", billingCycle: "monthly", currency: "USD" },
            }),
        (err) => err.statusCode === 503 && err.code === "USD_COMING_SOON"
    )

    process.env.PAYPAL_ENABLED = "true"
    process.env.PAYPAL_MODE = "sandbox"
    process.env.PAYPAL_CLIENT_ID = "pp_sandbox_id"
    process.env.PAYPAL_CLIENT_SECRET = "pp_sandbox_secret"

    const mockFetch = async (url) => {
        if (String(url).includes("/v1/oauth2/token")) {
            return { ok: true, json: async () => ({ access_token: "tok_123", expires_in: 3600 }) }
        }
        if (String(url).includes("/capture")) {
            return {
                ok: true,
                json: async () => ({
                    id: "PP-ORDER-777",
                    status: "COMPLETED",
                    purchase_units: [
                        {
                            payments: {
                                captures: [
                                    { id: "PP-CAP-888", amount: { value: "7.99", currency_code: "USD" } },
                                ],
                            },
                        },
                    ],
                }),
            }
        }
        return {
            ok: true,
            json: async () => ({
                id: "PP-ORDER-777",
                links: [{ rel: "approve", href: "/paypal-mock-approve?token=PP-ORDER-777" }],
            }),
        }
    }

    const svcEnabled = createPaymentService({
        db,
        razorpay: { getKeyMode: () => "test" },
        paypal: createPayPalGatewayAdapter({ fetchFn: mockFetch }),
        creditSvc: {
            grantPlanCredits: async () => ({ granted: 600 }),
            getCreditBalance: async (u) => ({ planId: u.planId, totalCredits: 650 }),
        },
        b5Repo: {
            activateUserPlan: async ({ userId, planId }) => {
                const u = db._state.users.get(userId)
                u.planId = planId
                return { user: u, subscription: { userId, planId, status: "active" } }
            },
        },
        cache: { del: async () => {}, delByPrefix: async () => {} },
    })

    const created = await svcEnabled.createCheckoutOrder({
        user: db._state.users.get(1),
        input: { planId: "pro", billingCycle: "monthly", currency: "USD" },
        idempotencyKey: "idem-pp-1",
    })
    assert.equal(created.provider, "paypal")
    assert.equal(created.orderId, "PP-ORDER-777")
    assert.equal(created.totalUsd, 7.99)

    const captured = await svcEnabled.capturePayPalPayment({
        user: db._state.users.get(1),
        paypalOrderId: "PP-ORDER-777",
    })
    assert.equal(captured.alreadyFulfilled, false)
    assert.equal(db._state.users.get(1).planId, "pro")

    process.env.PAYPAL_ENABLED = "false"
})

test("5. Server-side amount mismatch tampering guard & browser-close order reconciliation", async () => {
    const db = buildMockDb()
    let grantedCount = 0

    await db.paymentOrder.create({
        data: {
            userId: 1,
            provider: "razorpay",
            providerOrderId: "order_tamper_1",
            idempotencyKey: "idem_tamper_1",
            receiptNumber: "STQ-TMP-1",
            itemType: "topup",
            packId: "cram_300",
            billingCycle: "one_time",
            currency: "INR",
            subtotalMinor: 14900,
            discountMinor: 0,
            taxRatePercent: 18,
            taxMinor: 2682,
            totalMinor: 17582,
            status: "pending",
        },
    })

    const svc = createPaymentService({
        db,
        razorpay: {
            getKeyMode: () => "test",
            fetchOrderPayments: async () => ({
                items: [{ id: "pay_rec_1", status: "captured", amount: 17582, currency: "INR" }],
            }),
        },
        paypal: createPayPalGatewayAdapter(),
        creditSvc: {
            grantTopupPack: async () => {
                grantedCount += 1
                return { granted: 300 }
            },
            getCreditBalance: async () => ({ totalCredits: 350 }),
        },
        b5Repo: {},
        cache: { del: async () => {}, delByPrefix: async () => {} },
    })

    const order = await db.paymentOrder.findUnique({ where: { providerOrderId: "order_tamper_1" } })

    // Tampered amount (e.g. paid 100 paise instead of 17582 paise) rejected
    await assert.rejects(
        () =>
            svc.fulfillPaymentOrder({
                order,
                providerPaymentId: "pay_bad_1",
                paidAmountMinor: 100,
                paidCurrency: "INR",
            }),
        /amount mismatch/
    )
    assert.equal(order.status, "failed")
    assert.equal(grantedCount, 0)

    // Reset to pending and test browser-close reconciliation fallback
    order.status = "pending"
    const reconciled = await svc.reconcileOrderStatus({
        user: db._state.users.get(1),
        providerOrderId: "order_tamper_1",
    })
    assert.equal(reconciled.reconciled, true)
    assert.equal(reconciled.receipt.status, "fulfilled")
    assert.equal(grantedCount, 1)
})
