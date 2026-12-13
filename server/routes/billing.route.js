import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import {
    getPlans,
    previewCheckout,
    createOrder,
    verifyOrder,
    capturePayPalOrder,
    getOrderStatus,
    getPaymentHistory,
    getCreditsStatus,
    getCreditLedger,
    validateReferralCode,
    getReferralDashboard,
    claimReferral,
} from "../controllers/billing.controller.js"

const router = Router()

router.route("/plans").get(getPlans)
router.route("/subscription").get(verifyJWT, getCreditsStatus)
router.route("/checkout/preview").post(verifyJWT, previewCheckout)
router.route("/orders").post(verifyJWT, createOrder)
router.route("/orders/:orderId/status").get(verifyJWT, getOrderStatus)
router.route("/verify").post(verifyJWT, verifyOrder)
router.route("/paypal/capture").post(verifyJWT, capturePayPalOrder)
router.route("/payments").get(verifyJWT, getPaymentHistory)
router.route("/credits").get(verifyJWT, getCreditsStatus)
router.route("/credits/ledger").get(verifyJWT, getCreditLedger)
router.route("/referral/validate/:code").get(validateReferralCode)
router.route("/referral/me").get(verifyJWT, getReferralDashboard)
router.route("/referral/claim").post(verifyJWT, claimReferral)

export default router
