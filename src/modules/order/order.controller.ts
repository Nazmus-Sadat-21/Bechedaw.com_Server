import type { Request, Response } from "express";
import { sendCreated, sendSuccess } from "../../utils/sendResponse.js";
import {
  adminListOrders,
  cancelOrder,
  createOrder,
  deliverOrder,
  getOrderById,
  listMyOrders,
  listSellerSales,
  requestRefund,
  shipOrder,
} from "./order.service.js";
import { adminOrderQuerySchema, createOrderSchema, idParamSchema, orderQuerySchema, refundRequestSchema } from "./order.validation.js";

export async function createOrderHandler(req: Request, res: Response) {
  const input = createOrderSchema.parse(req.validated.body ?? req.body);
  sendCreated(res, await createOrder(req.user!.id, input), "Order created");
}
export async function myOrdersHandler(req: Request, res: Response) {
  const q = orderQuerySchema.parse(req.validated.query ?? req.query);
  const { items, meta } = await listMyOrders(req.user!.id, q);
  sendSuccess(res, items, undefined, meta);
}
export async function orderDetailHandler(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.validated.params ?? req.params);
  sendSuccess(res, await getOrderById(id, req.user!));
}
export async function cancelHandler(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.validated.params ?? req.params);
  sendSuccess(res, await cancelOrder(id, req.user!.id), "Order cancelled");
}
export async function refundRequestHandler(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.validated.params ?? req.params);
  const body = refundRequestSchema.parse(req.validated.body ?? req.body);
  sendSuccess(res, await requestRefund(id, req.user!.id, body.reason), "Refund requested");
}
export async function sellerSalesHandler(req: Request, res: Response) {
  const q = orderQuerySchema.parse(req.validated.query ?? req.query);
  const { items, meta } = await listSellerSales(req.user!.id, q);
  sendSuccess(res, items, undefined, meta);
}
export async function shipHandler(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.validated.params ?? req.params);
  sendSuccess(res, await shipOrder(id, req.user!.id), "Order shipped");
}
export async function deliverHandler(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.validated.params ?? req.params);
  sendSuccess(res, await deliverOrder(id, req.user!), "Order delivered");
}
export async function adminOrdersHandler(req: Request, res: Response) {
  const q = adminOrderQuerySchema.parse(req.validated.query ?? req.query);
  const { items, meta } = await adminListOrders(q);
  sendSuccess(res, items, undefined, meta);
}
