import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import {
    getPlans,
    previewCheckout,
    createOrder,
    verifyOrder,
    getCreditsStatus,
    claimReferral,
} from "../controllers/billing.controller.js"

const router = Router()

router.route("/plans").get(getPlans)
router.route("/subscription").get(verifyJWT, getCreditsStatus)
router.route("/checkout/preview").post(verifyJWT, previewCheckout)
router.route("/orders").post(verifyJWT, createOrder)
router.route("/verify").post(verifyJWT, verifyOrder)
router.route("/credits").get(verifyJWT, getCreditsStatus)
router.route("/referral/claim").post(verifyJWT, claimReferral)

export default router
