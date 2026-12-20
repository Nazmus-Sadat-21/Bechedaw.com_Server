import { Router } from "express";
import { requireApprovedSeller, requireBuyer, requireRole, verifyJWT } from "../../middlewares/auth.js";
import { asyncHandler } from "../../middlewares/errorHandler.js";
import { validate } from "../../middlewares/validate.js";
import {
  adminOrdersHandler,
  cancelHandler,
  createOrderHandler,
  deliverHandler,
  myOrdersHandler,
  orderDetailHandler,
  refundRequestHandler,
  sellerSalesHandler,
  shipHandler,
} from "./order.controller.js";
import { adminOrderQuerySchema, createOrderSchema, idParamSchema, orderQuerySchema, refundRequestSchema } from "./order.validation.js";

export const orderRoutes = Router();
orderRoutes.post("/", verifyJWT, requireBuyer, validate({ body: createOrderSchema }), asyncHandler(createOrderHandler));
orderRoutes.get("/my", verifyJWT, requireBuyer, validate({ query: orderQuerySchema }), asyncHandler(myOrdersHandler));
orderRoutes.get("/:id", verifyJWT, validate({ params: idParamSchema }), asyncHandler(orderDetailHandler));
orderRoutes.patch("/:id/cancel", verifyJWT, requireBuyer, validate({ params: idParamSchema }), asyncHandler(cancelHandler));
orderRoutes.patch("/:id/refund-request", verifyJWT, requireBuyer, validate({ params: idParamSchema, body: refundRequestSchema }), asyncHandler(refundRequestHandler));
orderRoutes.patch("/:id/ship", verifyJWT, requireApprovedSeller, validate({ params: idParamSchema }), asyncHandler(shipHandler));
orderRoutes.patch("/:id/deliver", verifyJWT, validate({ params: idParamSchema }), asyncHandler(deliverHandler));

export const sellerSalesRoutes = Router();
sellerSalesRoutes.get("/", verifyJWT, requireApprovedSeller, validate({ query: orderQuerySchema }), asyncHandler(sellerSalesHandler));

export const adminOrderRoutes = Router();
adminOrderRoutes.get("/", verifyJWT, requireRole("admin"), validate({ query: adminOrderQuerySchema }), asyncHandler(adminOrdersHandler));
