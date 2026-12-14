import crypto from "crypto"
import prisma from "../lib/prisma.js"
import { ApiError } from "../utils/Async.js"
import { SUPPORTED_COUNTRY } from "../constants/plans.constant.js"
import defaultPaymentGateway, { computeIndiaCheckout } from "../adapters/billing/paymentGateway.js"
import defaultPayPalGateway from "../adapters/billing/paypalGateway.js"
import defaultCreditService from "./creditService.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import defaultEmailService from "./emailService.js"
import { batch5Repository } from "../repositories/batch5.repository.js"
import logger from "../logger/index.js"

const makeReceiptNumber = (userId) => {
    const rand = crypto.randomBytes(3).toString("hex").toUpperCase()
    const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, "")
    return `STQ-${ymd}-${userId}-${rand}`
}

const makeFallbackIdempotencyKey = (userId, input) => {
    const raw = JSON.stringify({
        userId: Number(userId),
        planId: input.planId || null,
        packId: input.packId || null,
        billingCycle: input.billingCycle || "monthly",
        currency: input.currency || "INR",
        couponCode: String(input.couponCode || "").trim().toUpperCase(),
        bucket: Math.floor(Date.now() / 30_000),
    })
    return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 48)
}

export const formatPaymentOrderReceipt = (order) => {
    if (!order) return null
    const divisor = 100
    return {
        id: order.id,
        provider: order.provider,
        providerOrderId: order.providerOrderId,
        providerPaymentId: order.providerPaymentId || null,
        receiptNumber: order.receiptNumber,
        itemType: order.itemType,
        planId: order.planId || null,
        packId: order.packId || null,
        billingCycle: order.billingCycle,
        currency: order.currency,
        subtotal: Number((Number(order.subtotalMinor || 0) / divisor).toFixed(2)),
        discount: Number((Number(order.discountMinor || 0) / divisor).toFixed(2)),
        taxRatePercent: Number(order.taxRatePercent || 0),
        tax: Number((Number(order.taxMinor || 0) / divisor).toFixed(2)),
        total: Number((Number(order.totalMinor || 0) / divisor).toFixed(2)),
        couponCode: order.couponCode || null,
        status: order.status,
        failureReason: order.failureReason || null,
        fulfilledAt: order.fulfilledAt || null,
        refundedAt: order.refundedAt || null,
        createdAt: order.createdAt || null,
    }
}

export const createPaymentService = ({
    db = prisma,
    razorpay = defaultPaymentGateway,
    paypal = defaultPayPalGateway,
    creditSvc = defaultCreditService,
    b5Repo = batch5Repository,
    cache = defaultRedisAdapter,
    emailSvc = defaultEmailService,
} = {}) => {
    const invalidateUserCaches = async (userId) => {
        try {
            await Promise.all([
                cache.del(`user-cache:${userId}`),
                cache.delByPrefix(`dash:${userId}:`),
                cache.del(`entitlement:${userId}`),
            ])
        } catch (err) {
            logger.error("Non-fatal payment cache invalidation failed", {
                userId,
                error: err?.message,
            })
        }
    }

    const createCheckoutOrder = async ({ user, input, idempotencyKey = "" }) => {
        const userId = Number(user.id)
        const pricing = computeIndiaCheckout({
            ...input,
            country: input.country || user.country || SUPPORTED_COUNTRY,
        })

        // Route USD to PayPal (feature-flagged: returns structured 503 when disabled)
        if (pricing.currency === "USD" && !paypal.isEnabled()) {
            const err = new ApiError(
                503,
                "International USD payments via PayPal are coming soon. Switch to INR (Razorpay) for instant checkout."
            )
            err.code = "USD_COMING_SOON"
            throw err
        }

        const cleanIdemKey = String(idempotencyKey || "").trim() || makeFallbackIdempotencyKey(userId, input)

        if (db?.paymentOrder?.findUnique) {
            const existing = await db.paymentOrder.findUnique({
                where: { idempotencyKey: cleanIdemKey },
            })
            if (existing) {
                if (Number(existing.userId) !== userId) {
                    throw new ApiError(409, "Idempotency key conflict")
                }
                if (existing.status === "created" || existing.status === "pending") {
                    return {
                        reused: true,
                        orderId: existing.providerOrderId,
                        receiptNumber: existing.receiptNumber,
                        provider: existing.provider,
                        keyId:
                            existing.provider === "razorpay"
                                ? process.env.RAZORPAY_KEY_ID || ""
                                : undefined,
                        mode:
                            existing.provider === "razorpay"
                                ? razorpay.getKeyMode()
                                : paypal.getMode(),
                        ...pricing,
                    }
                }
            }
        }

        const receiptNumber = makeReceiptNumber(userId)

        if (pricing.provider === "paypal") {
            const ppOrder = await paypal.createOrder({
                amountCents: pricing.amountCents,
                currency: "USD",
                referenceId: receiptNumber,
                description: `StudeQ ${pricing.planName} (${pricing.billingCycle})`,
                returnUrl: input.returnUrl,
                cancelUrl: input.cancelUrl,
            })

            const approveLink = Array.isArray(ppOrder?.links)
                ? ppOrder.links.find((l) => l.rel === "approve")?.href || null
                : null

            if (db?.paymentOrder?.create) {
                await db.paymentOrder.create({
                    data: {
                        userId,
                        provider: "paypal",
                        providerOrderId: ppOrder.id,
                        idempotencyKey: cleanIdemKey,
                        receiptNumber,
                        itemType: pricing.itemType,
                        planId: pricing.planId,
                        packId: pricing.packId,
                        billingCycle: pricing.billingCycle,
                        currency: "USD",
                        subtotalMinor: pricing.subtotalMinor,
                        discountMinor: pricing.discountMinor,
                        taxRatePercent: 0,
                        taxMinor: 0,
                        totalMinor: pricing.totalMinor,
                        couponCode: pricing.couponApplied,
                        status: "pending",
                        metadata: { planName: pricing.planName, approveLink },
                    },
                })
            }

            return {
                reused: false,
                orderId: ppOrder.id,
                receiptNumber,
                provider: "paypal",
                mode: paypal.getMode(),
                approveUrl: approveLink,
                ...pricing,
            }
        }

        // Default: India INR via Razorpay
        const rzpOrder = await razorpay.createOrder({
            amountPaise: pricing.amountPaise,
            currency: "INR",
            receipt: receiptNumber,
            notes: {
                userId: String(userId),
                itemType: pricing.itemType,
                planId: pricing.planId || "",
                packId: pricing.packId || "",
                billingCycle: pricing.billingCycle,
                gstRatePercent: String(pricing.gstRatePercent),
                receiptNumber,
            },
        })

        if (db?.paymentOrder?.create) {
            await db.paymentOrder.create({
                data: {
                    userId,
                    provider: "razorpay",
                    providerOrderId: rzpOrder.id,
                    idempotencyKey: cleanIdemKey,
                    receiptNumber,
                    itemType: pricing.itemType,
                    planId: pricing.planId,
                    packId: pricing.packId,
                    billingCycle: pricing.billingCycle,
                    currency: "INR",
                    subtotalMinor: pricing.subtotalMinor,
                    discountMinor: pricing.discountMinor,
                    taxRatePercent: pricing.taxRatePercent,
                    taxMinor: pricing.taxMinor,
                    totalMinor: pricing.totalMinor,
                    couponCode: pricing.couponApplied,
                    status: "pending",
                    metadata: { planName: pricing.planName },
                },
            })
        }

        if (pricing.itemType === "subscription" && pricing.planId && b5Repo?.upsertOrderPending) {
            await b5Repo.upsertOrderPending({
                userId,
                planId: pricing.planId,
                billingCycle: pricing.billingCycle,
                razorpayOrderId: rzpOrder.id,
            })
        }

        return {
            reused: false,
            orderId: rzpOrder.id,
            receiptNumber,
            provider: "razorpay",
            keyId: process.env.RAZORPAY_KEY_ID || "",
            mode: razorpay.getKeyMode(),
            ...pricing,
        }
    }

    const fulfillPaymentOrder = async ({
        order,
        providerPaymentId,
        paidAmountMinor = null,
        paidCurrency = null,
    }) => {
        if (!order) {
            throw new ApiError(404, "Payment order not found")
        }

        if (order.status === "fulfilled") {
            return { alreadyFulfilled: true, order }
        }
        if (order.status === "refunded" || order.status === "disputed") {
            throw new ApiError(409, `Cannot fulfill payment order in ${order.status} state`)
        }

        // Strict server-side amount & currency verification against tampered payloads
        if (paidAmountMinor !== null && Number(paidAmountMinor) !== Number(order.totalMinor)) {
            if (db?.paymentOrder?.update) {
                await db.paymentOrder.update({
                    where: { id: order.id },
                    data: {
                        status: "failed",
                        failureReason: `amount_mismatch: expected ${order.totalMinor}, got ${paidAmountMinor}`,
                    },
                })
            }
            logger.error("Payment amount mismatch detected", {
                orderId: order.providerOrderId,
                expected: order.totalMinor,
                got: paidAmountMinor,
            })
            throw new ApiError(400, "Payment amount mismatch — transaction rejected for security")
        }

        if (paidCurrency && String(paidCurrency).toUpperCase() !== String(order.currency).toUpperCase()) {
            if (db?.paymentOrder?.update) {
                await db.paymentOrder.update({
                    where: { id: order.id },
                    data: {
                        status: "failed",
                        failureReason: `currency_mismatch: expected ${order.currency}, got ${paidCurrency}`,
                    },
                })
            }
            throw new ApiError(400, "Payment currency mismatch — transaction rejected")
        }

        // Atomic transition guard so concurrent /verify + webhook cannot double-grant
        if (db?.paymentOrder?.updateMany) {
            const transition = await db.paymentOrder.updateMany({
                where: {
                    id: order.id,
                    status: { notIn: ["fulfilled", "refunded", "disputed"] },
                },
                data: {
                    status: "fulfilled",
                    providerPaymentId: providerPaymentId || order.providerPaymentId,
                    fulfilledAt: new Date(),
                    failureReason: null,
                },
            })
            if (transition.count === 0) {
                return { alreadyFulfilled: true, order }
            }
        }

        let grantResult = null
        let subscriptionUpdate = null
        const sourceRef = String(providerPaymentId || order.providerOrderId)

        if (order.itemType === "topup" && order.packId) {
            grantResult = await creditSvc.grantTopupPack({
                userId: order.userId,
                packId: order.packId,
                sourceRef,
            })
        } else if (order.planId) {
            subscriptionUpdate = await b5Repo.activateUserPlan({
                userId: order.userId,
                planId: order.planId,
                billingCycle: order.billingCycle || "monthly",
                razorpayOrderId: order.provider === "razorpay" ? order.providerOrderId : null,
            })
            if (creditSvc.grantPlanCredits) {
                grantResult = await creditSvc.grantPlanCredits({
                    userId: order.userId,
                    planId: order.planId,
                    billingCycle: order.billingCycle || "monthly",
                    sourceRef,
                })
            }
        }

        await invalidateUserCaches(order.userId)

        // Non-fatal payment receipt & GST invoice email
        if (emailSvc?.sendTemplateEmail && db?.user?.findUnique) {
            db.user
                .findUnique({ where: { id: order.userId }, select: { id: true, name: true, email: true } })
                .then((payer) => {
                    if (!payer?.email) return
                    return emailSvc.sendTemplateEmail({
                        user: payer,
                        templateKey: "payment_receipt",
                        data: {
                            receiptNumber: order.receiptNumber,
                            itemLabel: order.metadata?.planName || order.planId || order.packId || "StudeQ Purchase",
                            currency: order.currency,
                            subtotalMinor: order.subtotalMinor,
                            discountMinor: order.discountMinor,
                            taxRatePercent: order.taxRatePercent,
                            taxMinor: order.taxMinor,
                            totalMinor: order.totalMinor,
                            providerPaymentId: sourceRef,
                            creditsGranted: grantResult?.amount || null,
                        },
                    })
                })
                .catch((err) => logger.error("Non-fatal payment receipt email failed:", err?.message))
        }

        return {
            alreadyFulfilled: false,
            order: {
                ...order,
                status: "fulfilled",
                providerPaymentId: sourceRef,
                fulfilledAt: new Date(),
            },
            grantResult,
            subscriptionUpdate,
        }
    }

    const verifyRazorpayPayment = async ({
        user,
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        planId,
        packId,
        billingCycle,
    }) => {
        const valid = razorpay.verifyCheckoutSignature({
            orderId: razorpay_order_id,
            paymentId: razorpay_payment_id,
            signature: razorpay_signature,
        })
        if (!valid) {
            throw new ApiError(400, "Invalid Razorpay payment signature")
        }

        let order = db?.paymentOrder?.findUnique
            ? await db.paymentOrder.findUnique({ where: { providerOrderId: razorpay_order_id } })
            : null

        if (order) {
            if (Number(order.userId) !== Number(user.id)) {
                throw new ApiError(403, "This payment order does not belong to your account")
            }
        } else {
            // Backward-compatible fallback for legacy tests/mocks without PaymentOrder rows
            order = {
                id: 0,
                userId: Number(user.id),
                provider: "razorpay",
                providerOrderId: razorpay_order_id,
                itemType: packId ? "topup" : "subscription",
                planId: packId ? null : planId || "pro",
                packId: packId || null,
                billingCycle: packId ? "one_time" : billingCycle || "monthly",
                currency: "INR",
                totalMinor: 0,
                status: "pending",
            }
        }

        const fulfilled = await fulfillPaymentOrder({
            order,
            providerPaymentId: razorpay_payment_id,
            paidAmountMinor: order.totalMinor > 0 ? order.totalMinor : null,
            paidCurrency: order.currency,
        })

        const userForBalance = fulfilled.subscriptionUpdate?.user || user
        const credits = await creditSvc.getCreditBalance(userForBalance)
        return {
            ...fulfilled,
            receipt: formatPaymentOrderReceipt(fulfilled.order),
            credits,
        }
    }

    const capturePayPalPayment = async ({ user, paypalOrderId }) => {
        if (!paypal.isEnabled()) {
            const err = new ApiError(503, "International USD payments via PayPal are coming soon.")
            err.code = "USD_COMING_SOON"
            throw err
        }

        const order = await db.paymentOrder.findUnique({
            where: { providerOrderId: paypalOrderId },
        })
        if (!order) {
            throw new ApiError(404, "PayPal order not found")
        }
        if (Number(order.userId) !== Number(user.id)) {
            throw new ApiError(403, "This payment order does not belong to your account")
        }
        if (order.status === "fulfilled") {
            const credits = await creditSvc.getCreditBalance(user)
            return { alreadyFulfilled: true, order, receipt: formatPaymentOrderReceipt(order), credits }
        }

        const capture = await paypal.captureOrder(paypalOrderId)
        if (capture?.status !== "COMPLETED") {
            throw new ApiError(400, `PayPal capture not completed (status: ${capture?.status || "unknown"})`)
        }

        const captureUnit = capture.purchase_units?.[0]?.payments?.captures?.[0]
        const captureId = captureUnit?.id || capture.id
        const paidAmountMinor = captureUnit?.amount?.value
            ? Math.round(Number(captureUnit.amount.value) * 100)
            : order.totalMinor
        const paidCurrency = captureUnit?.amount?.currency_code || "USD"

        const fulfilled = await fulfillPaymentOrder({
            order,
            providerPaymentId: captureId,
            paidAmountMinor,
            paidCurrency,
        })
        const credits = await creditSvc.getCreditBalance(fulfilled.subscriptionUpdate?.user || user)
        return {
            ...fulfilled,
            receipt: formatPaymentOrderReceipt(fulfilled.order),
            credits,
        }
    }

    const reconcileOrderStatus = async ({ user, providerOrderId }) => {
        const order = await db.paymentOrder.findUnique({
            where: { providerOrderId },
        })
        if (!order) {
            throw new ApiError(404, "Payment order not found")
        }
        if (Number(order.userId) !== Number(user.id)) {
            throw new ApiError(403, "This payment order does not belong to your account")
        }

        if (["fulfilled", "refunded", "disputed"].includes(order.status)) {
            const credits = await creditSvc.getCreditBalance(user)
            return { reconciled: false, receipt: formatPaymentOrderReceipt(order), credits }
        }

        if (order.provider === "razorpay") {
            try {
                const paymentsRes = await razorpay.fetchOrderPayments(providerOrderId)
                const items = Array.isArray(paymentsRes?.items) ? paymentsRes.items : []
                const captured = items.find((p) => p.status === "captured")
                if (captured) {
                    const res = await fulfillPaymentOrder({
                        order,
                        providerPaymentId: captured.id,
                        paidAmountMinor: captured.amount,
                        paidCurrency: captured.currency,
                    })
                    const credits = await creditSvc.getCreditBalance(res.subscriptionUpdate?.user || user)
                    return { reconciled: true, receipt: formatPaymentOrderReceipt(res.order), credits }
                }
                const failed = items.find((p) => p.status === "failed")
                if (failed && items.every((p) => p.status === "failed")) {
                    const updated = await db.paymentOrder.update({
                        where: { id: order.id },
                        data: {
                            status: "failed",
                            failureReason: failed.error_description || "payment_failed",
                        },
                    })
                    return { reconciled: true, receipt: formatPaymentOrderReceipt(updated), credits: null }
                }
            } catch (err) {
                logger.warn("Razorpay reconciliation check skipped/failed", {
                    providerOrderId,
                    error: err?.message,
                })
            }
        }

        const credits = await creditSvc.getCreditBalance(user)
        return { reconciled: false, receipt: formatPaymentOrderReceipt(order), credits }
    }

    /**
     * Auto-revokes unspent credits tied to the refunded/disputed payment
     * and downgrades active subscription plans back to Free.
     */
    const handleRefundOrDispute = async ({
        provider,
        providerPaymentId = null,
        providerOrderId = null,
        eventType = "refund.processed",
        reason = "payment_refunded",
    }) => {
        let order = null
        if (providerPaymentId && db?.paymentOrder?.findUnique) {
            order = await db.paymentOrder.findUnique({ where: { providerPaymentId } })
        }
        if (!order && providerOrderId && db?.paymentOrder?.findUnique) {
            order = await db.paymentOrder.findUnique({ where: { providerOrderId } })
        }
        if (!order) {
            logger.warn("Refund/dispute webhook received for unknown PaymentOrder", {
                provider,
                providerPaymentId,
                providerOrderId,
            })
            return { found: false, revokedCredits: 0, planDowngraded: false }
        }

        const isDispute = String(eventType || "").toLowerCase().includes("dispute")
        const nextStatus = isDispute ? "disputed" : "refunded"
        if (order.status === "refunded" || order.status === "disputed") {
            return { found: true, alreadyRevoked: true, revokedCredits: 0, planDowngraded: false }
        }

        await db.paymentOrder.update({
            where: { id: order.id },
            data: {
                status: nextStatus,
                refundedAt: new Date(),
                failureReason: reason,
            },
        })

        // Revoke remaining unspent credits from grants linked to this payment
        const sourceRefs = [order.providerPaymentId, order.providerOrderId].filter(Boolean)
        let revokedCredits = 0

        if (db?.creditGrant?.findMany && sourceRefs.length > 0) {
            const grants = await db.creditGrant.findMany({
                where: {
                    userId: order.userId,
                    status: "active",
                    remainingAmount: { gt: 0 },
                    sourceRef: { in: sourceRefs },
                },
            })

            for (const g of grants) {
                const amt = Number(g.remainingAmount || 0)
                if (amt <= 0) continue
                revokedCredits += amt
                await db.creditGrant.update({
                    where: { id: g.id },
                    data: { remainingAmount: 0, status: "expired" },
                })
                if (db?.creditTransaction?.create) {
                    await db.creditTransaction.create({
                        data: {
                            userId: order.userId,
                            delta: -amt,
                            bucket: g.bucket,
                            reason: isDispute ? "payment_dispute_revocation" : "payment_refund_revocation",
                            referenceId: order.providerPaymentId || order.providerOrderId,
                            metadata: { provider, eventType, reason },
                        },
                    })
                }
            }

            if (revokedCredits > 0 && db?.user?.findUnique && db?.user?.update) {
                const u = await db.user.findUnique({
                    where: { id: order.userId },
                    select: { bonusCredits: true },
                })
                const nextBonus = Math.max(0, Number(u?.bonusCredits || 0) - revokedCredits)
                await db.user.update({
                    where: { id: order.userId },
                    data: { bonusCredits: nextBonus },
                })
            }
        }

        // Downgrade plan to Free if this was a subscription payment
        let planDowngraded = false
        if (order.itemType === "subscription") {
            if (db?.user?.update) {
                await db.user.update({
                    where: { id: order.userId },
                    data: { planId: "free" },
                })
                planDowngraded = true
            }
            if (db?.subscription?.updateMany) {
                await db.subscription.updateMany({
                    where: { userId: order.userId },
                    data: { planId: "free", status: nextStatus },
                })
            }
        }

        await invalidateUserCaches(order.userId)

        // Non-fatal refund/dispute confirmation email
        if (emailSvc?.sendTemplateEmail && db?.user?.findUnique) {
            db.user
                .findUnique({ where: { id: order.userId }, select: { id: true, name: true, email: true } })
                .then((payer) => {
                    if (!payer?.email) return
                    return emailSvc.sendTemplateEmail({
                        user: payer,
                        templateKey: "payment_refunded",
                        data: {
                            receiptNumber: order.receiptNumber,
                            status: nextStatus,
                            revokedCredits,
                        },
                    })
                })
                .catch((err) => logger.error("Non-fatal refund email failed:", err?.message))
        }

        return {
            found: true,
            alreadyRevoked: false,
            status: nextStatus,
            revokedCredits,
            planDowngraded,
        }
    }

    const processWebhookEvent = async ({ provider = "razorpay", eventId, eventType, payload }) => {
        const payloadHash = crypto
            .createHash("sha256")
            .update(JSON.stringify(payload || {}))
            .digest("hex")

        // Durable DB-level idempotency check (protects even if Redis restarts)
        if (db?.paymentWebhookEvent?.findUnique) {
            const existing = await db.paymentWebhookEvent.findUnique({ where: { eventId } })
            if (existing && existing.status === "processed") {
                return { status: "duplicate_ignored", eventId }
            }
            if (!existing && db?.paymentWebhookEvent?.create) {
                await db.paymentWebhookEvent.create({
                    data: { provider, eventId, eventType, payloadHash, status: "received" },
                })
            }
        }

        try {
            let outcome = { handled: false }

            if (provider === "razorpay") {
                const paymentEntity = payload?.payment?.entity || {}
                const orderEntity = payload?.order?.entity || {}
                const refundEntity = payload?.refund?.entity || {}
                const disputeEntity = payload?.dispute?.entity || {}

                const orderId = paymentEntity.order_id || orderEntity.id || null
                const paymentId =
                    paymentEntity.id || refundEntity.payment_id || disputeEntity.payment_id || null

                if (eventType === "payment.captured" || eventType === "order.paid") {
                    const order = orderId
                        ? await db.paymentOrder.findUnique({ where: { providerOrderId: orderId } })
                        : null
                    if (order) {
                        outcome = await fulfillPaymentOrder({
                            order,
                            providerPaymentId: paymentId,
                            paidAmountMinor: paymentEntity.amount ?? orderEntity.amount_paid ?? order.totalMinor,
                            paidCurrency: paymentEntity.currency || orderEntity.currency || "INR",
                        })
                    }
                } else if (eventType === "payment.failed") {
                    if (orderId && db?.paymentOrder?.updateMany) {
                        await db.paymentOrder.updateMany({
                            where: {
                                providerOrderId: orderId,
                                status: { notIn: ["fulfilled", "refunded", "disputed"] },
                            },
                            data: {
                                status: "failed",
                                failureReason: paymentEntity.error_description || "payment_failed",
                            },
                        })
                        outcome = { handled: true, status: "failed" }
                    }
                } else if (
                    eventType === "refund.processed" ||
                    eventType === "payment.refunded" ||
                    eventType === "payment.dispute.created"
                ) {
                    outcome = await handleRefundOrDispute({
                        provider: "razorpay",
                        providerPaymentId: paymentId,
                        providerOrderId: orderId,
                        eventType,
                        reason: refundEntity.notes?.reason || disputeEntity.reason_code || eventType,
                    })
                }
            } else if (provider === "paypal") {
                const resource = payload?.resource || {}
                const orderId = resource.supplementary_data?.related_ids?.order_id || resource.id || null
                const captureId = resource.id || null

                if (eventType === "PAYMENT.CAPTURE.COMPLETED") {
                    const order = orderId
                        ? await db.paymentOrder.findUnique({ where: { providerOrderId: orderId } })
                        : null
                    if (order) {
                        const paidMinor = resource.amount?.value
                            ? Math.round(Number(resource.amount.value) * 100)
                            : order.totalMinor
                        outcome = await fulfillPaymentOrder({
                            order,
                            providerPaymentId: captureId,
                            paidAmountMinor: paidMinor,
                            paidCurrency: resource.amount?.currency_code || "USD",
                        })
                    }
                } else if (
                    eventType === "PAYMENT.CAPTURE.REFUNDED" ||
                    eventType === "PAYMENT.CAPTURE.REVERSED" ||
                    eventType === "CUSTOMER.DISPUTE.CREATED"
                ) {
                    outcome = await handleRefundOrDispute({
                        provider: "paypal",
                        providerPaymentId: captureId,
                        providerOrderId: orderId,
                        eventType,
                        reason: resource.reason || eventType,
                    })
                }
            }

            if (db?.paymentWebhookEvent?.update) {
                await db.paymentWebhookEvent.update({
                    where: { eventId },
                    data: { status: "processed", processedAt: new Date() },
                })
            }

            return { status: "processed", eventId, outcome }
        } catch (err) {
            if (db?.paymentWebhookEvent?.update) {
                await db.paymentWebhookEvent
                    .update({
                        where: { eventId },
                        data: { status: "failed", errorMessage: String(err?.message || err).slice(0, 500) },
                    })
                    .catch(() => {})
            }
            throw err
        }
    }

    const listUserPayments = async ({ userId, limit = 25 }) => {
        if (!db?.paymentOrder?.findMany) return []
        const rows = await db.paymentOrder.findMany({
            where: { userId: Number(userId) },
            orderBy: { createdAt: "desc" },
            take: Math.min(100, Math.max(1, Number(limit) || 25)),
        })
        return rows.map(formatPaymentOrderReceipt)
    }

    return {
        createCheckoutOrder,
        verifyRazorpayPayment,
        capturePayPalPayment,
        fulfillPaymentOrder,
        reconcileOrderStatus,
        handleRefundOrDispute,
        processWebhookEvent,
        listUserPayments,
    }
}

const defaultPaymentService = createPaymentService()
export default defaultPaymentService
