import type { Request, Response } from "express";
import { env } from "../../config/env.js";
import { sendSuccess } from "../../utils/sendResponse.js";
import { adminRefundOrder, adminTransactions, createCheckoutSession, getReceiptUrl, handleCallback, handleWebhook, listMyPayments, listSellerPayments } from "./payment.service.js";
import { callbackQuerySchema, checkoutSchema, idParamSchema } from "./payment.validation.js";

export async function checkoutHandler(req: Request, res: Response) {
  const body = checkoutSchema.parse(req.validated.body ?? req.body);
  sendSuccess(res, await createCheckoutSession(req.user!.id, body.orderId));
}

export async function callbackHandler(req: Request, res: Response) {
  const q = callbackQuerySchema.parse(req.query);
  const { result } = await handleCallback(q.session_id);
  const orderId = (result as any).orderId;
  const ok = (result as any).ok && !(result as any).refunded && (result as any).reason !== "not_paid";
  const base = env.CLIENT_URL;
  const url = ok && orderId ? `${base}/payment/success?orderId=${orderId}` : `${base}/payment/failed${orderId ? `?orderId=${orderId}` : ""}`;
  res.redirect(url);
}

export async function webhookHandler(req: Request, res: Response) {
  const sig = req.headers["stripe-signature"];
  if (typeof sig !== "string") {
    res.status(400).send("Missing stripe-signature");
    return;
  }
  const result = await handleWebhook(req.body as Buffer, sig);
  res.json(result);
}

export async function myPaymentsHandler(req: Request, res: Response) {
  const page = Math.max(1, Number(req.query.page ?? 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 12)));
  const { items, meta } = await listMyPayments(req.user!.id, page, limit);
  sendSuccess(res, items, undefined, meta);
}

export async function receiptHandler(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.validated.params ?? req.params);
  sendSuccess(res, await getReceiptUrl(id, { id: req.user!.id, role: req.user!.role }));
}

export async function sellerPaymentsHandler(req: Request, res: Response) {
  const page = Math.max(1, Number(req.query.page ?? 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 12)));
  const { items, meta } = await listSellerPayments(req.user!.id, page, limit);
  sendSuccess(res, items, undefined, meta);
}

export async function adminTransactionsHandler(req: Request, res: Response) {
  const page = Math.max(1, Number(req.query.page ?? 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 12)));
  const { items, meta } = await adminTransactions(page, limit);
  sendSuccess(res, items, undefined, meta);
}

export async function adminRefundHandler(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.validated.params ?? req.params);
  sendSuccess(res, await adminRefundOrder(id), "Order refunded");
}
