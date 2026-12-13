import { Router } from "express"
import express from "express"
import { razorpayWebhookHandler, paypalWebhookHandler } from "../controllers/webhook.controller.js"

const router = Router()

router.route("/webhooks/razorpay").post(express.raw({ type: "application/json" }), razorpayWebhookHandler)
router.route("/webhooks/paypal").post(express.raw({ type: "application/json" }), paypalWebhookHandler)

export default router
