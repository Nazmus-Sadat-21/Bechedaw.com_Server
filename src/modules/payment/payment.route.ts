import { Router } from "express";
import express from "express";
import { requireApprovedSeller, requireBuyer, requireRole, verifyJWT } from "../../middlewares/auth.js";
import { asyncHandler } from "../../middlewares/errorHandler.js";
import { validate } from "../../middlewares/validate.js";
import { adminRefundHandler, adminTransactionsHandler, callbackHandler, checkoutHandler, myPaymentsHandler, receiptHandler, sellerPaymentsHandler, webhookHandler } from "./payment.controller.js";
import { checkoutSchema, idParamSchema } from "./payment.validation.js";

export const paymentRoutes = Router();
paymentRoutes.post("/checkout-session", verifyJWT, requireBuyer, validate({ body: checkoutSchema }), asyncHandler(checkoutHandler));
paymentRoutes.get("/callback", asyncHandler(callbackHandler));
paymentRoutes.get("/my", verifyJWT, requireBuyer, asyncHandler(myPaymentsHandler));
paymentRoutes.get("/:id/receipt", verifyJWT, validate({ params: idParamSchema }), asyncHandler(receiptHandler));

export const sellerPaymentRoutes = Router();
sellerPaymentRoutes.get("/", verifyJWT, requireApprovedSeller, asyncHandler(sellerPaymentsHandler));

export const adminPaymentRoutes = Router();
adminPaymentRoutes.get("/", verifyJWT, requireRole("admin"), asyncHandler(adminTransactionsHandler));

// webhook exported as handler for app.ts raw mount
export { webhookHandler };
export const adminRefundRoute = Router();
adminRefundRoute.patch("/:id/refund", verifyJWT, requireRole("admin"), validate({ params: idParamSchema }), asyncHandler(adminRefundHandler));
