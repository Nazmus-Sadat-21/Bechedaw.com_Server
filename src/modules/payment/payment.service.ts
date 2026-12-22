import { ObjectId, type Document, type Filter } from "mongodb";
import { collections, type ListingDoc } from "../../config/db.js";
import { env } from "../../config/env.js";
import { ApiError } from "../../utils/ApiError.js";
import { toObjectId } from "../../utils/objectId.js";
import { buildMeta } from "../../utils/sendResponse.js";
import { assertOrderTransition } from "../../utils/transitions.js";
import { notify } from "../notification/notification.service.js";
import { getStripe } from "./stripe.js";

const txId = () => `txn_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
const piId = (pi: unknown) => (typeof pi === "string" ? pi : (pi as { id?: string } | null)?.id);

async function refundPI(paymentIntent: unknown) {
  const id = piId(paymentIntent);
  if (!id) return undefined;
  const refund = await getStripe().refunds.create({ payment_intent: id }, { idempotencyKey: `refund_${id}` });
  return refund.id;
}

export async function createCheckoutSession(buyerId: string, orderIdRaw: string) {
  const orderId = toObjectId(orderIdRaw, "orderId");
  const order = await collections.orders().findOne({ _id: orderId });
  if (!order) throw ApiError.notFound("Order not found");
  if (order.buyerId.toString() !== buyerId) throw ApiError.forbidden("You do not own this order");
  if (order.status === "cancelled") throw new ApiError(409, "Cancelled orders cannot be paid", "INVALID_TRANSITION");
  if (!(order.status === "pending" && (order.paymentStatus === "unpaid" || order.paymentStatus === "failed"))) {
    throw new ApiError(409, "Order is not payable", "INVALID_TRANSITION");
  }

  const listing = await collections.listings().findOne({ _id: order.listingId, isDeleted: { $ne: true } });
  if (!listing || !["approved", "active"].includes(listing.status) || listing.sellerId.toString() !== order.sellerId.toString()) {
    throw new ApiError(409, "Listing is no longer available", "LISTING_UNAVAILABLE");
  }
  const seller = await collections.users().findOne({ _id: order.sellerId }, { projection: { isBanned: 1 } });
  if (!seller || seller.isBanned) throw new ApiError(409, "Listing is no longer available", "LISTING_UNAVAILABLE");

  let payment = await collections.payments().findOne({ orderId, status: "pending" }, { sort: { createdAt: -1 } });
  if (!payment) {
    payment = { _id: new ObjectId(), orderId, transactionId: txId(), amount: order.amount, method: "stripe", status: "pending", createdAt: new Date() };
    await collections.payments().insertOne(payment);
  }

  const session = await getStripe().checkout.sessions.create({
    mode: "payment",
    currency: "bdt",
    line_items: [{ quantity: 1, price_data: { currency: "bdt", unit_amount: Math.round(order.amount * 100), product_data: { name: order.listingSnapshot.title.slice(0, 120) } } }],
    metadata: { orderId: order._id.toString(), transactionId: payment.transactionId },
    success_url: `${env.SERVER_URL}/api/payments/callback?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.CLIENT_URL}/payment/cancelled?orderId=${order._id.toString()}`,
  });
  await collections.payments().updateOne({ _id: payment._id }, { $set: { gatewayResponse: { sessionId: session.id } } });
  return { url: session.url };
}

export async function fulfillCheckoutSession(session: any) {
  const orderIdRaw = session.metadata?.orderId;
  const transactionId = session.metadata?.transactionId;
  if (!orderIdRaw || !transactionId) return { ok: false, reason: "missing_metadata" as const };

  const orderId = toObjectId(orderIdRaw, "orderId");
  const payment = await collections.payments().findOne({ transactionId });
  if (!payment) return { ok: false, reason: "payment_not_found" as const };
  if (payment.status === "paid") return { ok: true, orderId: orderIdRaw, already: true as const };
  if (payment.status === "refunded") return { ok: true, orderId: orderIdRaw, refunded: true as const };

  const order = await collections.orders().findOne({ _id: orderId });
  if (!order) return { ok: false, reason: "order_not_found" as const };

  if (session.payment_status !== "paid") {
    await collections.payments().updateOne({ _id: payment._id, status: "pending" }, { $set: { status: "failed", gatewayResponse: { sessionId: session.id } } });
    if (order.paymentStatus !== "paid") await collections.orders().updateOne({ _id: orderId, paymentStatus: { $ne: "paid" } }, { $set: { paymentStatus: "failed", updatedAt: new Date() } });
    return { ok: false, reason: "not_paid" as const, orderId: orderIdRaw };
  }

  // Idempotent replay: order already fulfilled.
  if (order.paymentStatus === "paid" || ["confirmed", "shipped", "delivered", "refunded"].includes(order.status)) {
    await collections.payments().updateOne({ _id: payment._id, status: "pending" }, { $set: { status: "paid", gatewayResponse: { sessionId: session.id, paymentIntent: piId(session.payment_intent) } } });
    return { ok: true, orderId: orderIdRaw, already: true as const };
  }

  const now = new Date();
  const claimFilter: Filter<ListingDoc> = {
    _id: order.listingId,
    isDeleted: { $ne: true },
    $or: [{ status: { $in: ["approved", "active"] as any } }, { status: "sold", soldOrderId: order._id }],
  };
  const claimed = await collections.listings().findOneAndUpdate(
    claimFilter,
    { $set: { status: "sold", soldOrderId: order._id, updatedAt: now } },
    { returnDocument: "after" },
  );

  const canConfirm = !!claimed && order.status === "pending";
  if (!canConfirm) {
    // Release claim only if this order owned it but is no longer confirmable.
    if (claimed?.soldOrderId?.toString() === order._id.toString() && ["cancelled", "refunded"].includes(order.status)) {
      await collections.listings().updateOne({ _id: order.listingId, soldOrderId: order._id, status: "sold" } as Filter<ListingDoc>, { $set: { status: "approved", updatedAt: now }, $unset: { soldOrderId: "" } });
    }
    const refundId = await refundPI(session.payment_intent);
    await collections.payments().updateOne({ _id: payment._id, status: { $ne: "paid" } }, { $set: { status: "refunded", gatewayResponse: { sessionId: session.id, refundId } } });
    if (order.status === "pending") {
      await collections.orders().updateOne({ _id: orderId, status: "pending" }, { $set: { status: "cancelled", paymentStatus: "refunded", updatedAt: now }, $push: { timeline: { status: "cancelled", at: now } } });
    } else {
      await collections.orders().updateOne({ _id: orderId, paymentStatus: { $ne: "paid" } }, { $set: { paymentStatus: "refunded", updatedAt: now } });
    }
    await notify(order.buyerId, "refund_processed", "Payment refunded", `Your payment for "${order.listingSnapshot.title}" was refunded automatically.`, "/dashboard/orders");
    return { ok: true, refunded: true as const, orderId: orderIdRaw };
  }

  assertOrderTransition(order.status, "confirmed");
  const payRes = await collections.payments().updateOne(
    { _id: payment._id, status: "pending" },
    { $set: { status: "paid", gatewayResponse: { sessionId: session.id, paymentIntent: piId(session.payment_intent) } } },
  );
  if (payRes.modifiedCount === 0) return { ok: true, orderId: orderIdRaw, already: true as const };

  await collections.orders().updateOne(
    { _id: orderId, status: "pending" },
    { $set: { status: "confirmed", paymentStatus: "paid", updatedAt: now }, $push: { timeline: { status: "confirmed", at: now } } },
  );
  await notify(order.sellerId, "order_placed", "New order received", `Your listing "${order.listingSnapshot.title}" was purchased.`, "/dashboard/seller/sales");
  await notify(order.buyerId, "payment_success", "Payment successful", `Payment confirmed for "${order.listingSnapshot.title}".`, "/dashboard/orders");
  return { ok: true, orderId: orderIdRaw };
}

export async function handleCallback(sessionId: string) {
  const session = await getStripe().checkout.sessions.retrieve(sessionId);
  const result = await fulfillCheckoutSession(session);
  return { result, session };
}

export async function handleWebhook(rawBody: Buffer, signature: string) {
  if (!env.STRIPE_WEBHOOK_SECRET) throw new ApiError(500, "Webhook secret not configured", "SERVER_ERROR");
  const event = getStripe().webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
  if (event.type === "checkout.session.completed") {
    await fulfillCheckoutSession(event.data.object as any);
  } else if (event.type === "checkout.session.expired") {
    const session = event.data.object as any;
    const transactionId = session.metadata?.transactionId;
    const orderId = session.metadata?.orderId;
    if (transactionId) await collections.payments().updateOne({ transactionId, status: "pending" }, { $set: { status: "failed", gatewayResponse: { sessionId: session.id, expired: true } } });
    if (orderId && ObjectId.isValid(orderId)) {
      await collections.orders().updateOne({ _id: new ObjectId(orderId), paymentStatus: { $ne: "paid" } }, { $set: { paymentStatus: "failed", updatedAt: new Date() } });
    }
  }
  return { received: true };
}

async function listPayments(match: Document, page: number, limit: number) {
  const [result] = await collections.payments().aggregate([
    { $lookup: { from: "orders", localField: "orderId", foreignField: "_id", as: "_order" } },
    { $unwind: "$_order" },
    { $match: match },
    { $sort: { createdAt: -1, _id: -1 } },
    { $project: { _order: 0 } },
    { $facet: { items: [{ $skip: (page - 1) * limit }, { $limit: limit }], meta: [{ $count: "total" }] } },
  ]).toArray();
  const total = (result?.meta?.[0] as { total?: number } | undefined)?.total ?? 0;
  return { items: (result?.items ?? []) as Document[], meta: buildMeta(page, limit, total) };
}

export const listMyPayments = (buyerId: string, page: number, limit: number) =>
  listPayments({ "_order.buyerId": toObjectId(buyerId, "buyerId") }, page, limit);
export const listSellerPayments = (sellerId: string, page: number, limit: number) =>
  listPayments({ "_order.sellerId": toObjectId(sellerId, "sellerId") }, page, limit);

export async function adminTransactions(page: number, limit: number) {
  const [result] = await collections.payments().aggregate([
    { $sort: { createdAt: -1, _id: -1 } },
    { $lookup: { from: "orders", localField: "orderId", foreignField: "_id", as: "_order" } },
    { $set: { order: { $first: "$_order" } } },
    { $project: { _order: 0 } },
    { $facet: { items: [{ $skip: (page - 1) * limit }, { $limit: limit }], meta: [{ $count: "total" }] } },
  ]).toArray();
  const total = (result?.meta?.[0] as { total?: number } | undefined)?.total ?? 0;
  return { items: (result?.items ?? []) as Document[], meta: buildMeta(page, limit, total) };
}

export async function getReceiptUrl(orderIdRaw: string, user: { id: string; role: string }) {
  const orderId = toObjectId(orderIdRaw, "order id");
  const order = await collections.orders().findOne({ _id: orderId });
  if (!order) throw ApiError.notFound("Order not found");
  const isOwner = order.buyerId.toString() === user.id || order.sellerId.toString() === user.id || user.role === "admin";
  if (!isOwner) throw ApiError.forbidden("You do not have access to this order");
  if (order.paymentStatus !== "paid") throw new ApiError(409, "Receipt is available only for paid orders", "INVALID_TRANSITION");

  const payment = await collections.payments().findOne({ orderId, status: "paid" }, { sort: { createdAt: -1 } });
  if (!payment) throw ApiError.notFound("Paid payment not found");

  const stripe = getStripe();
  const gw = (payment.gatewayResponse ?? {}) as { paymentIntent?: string; sessionId?: string; receiptUrl?: string };
  if (gw.receiptUrl) return { url: gw.receiptUrl };

  let paymentIntentId = gw.paymentIntent;
  if (!paymentIntentId && gw.sessionId) {
    const session = await stripe.checkout.sessions.retrieve(gw.sessionId);
    paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent as any)?.id;
  }
  if (!paymentIntentId) throw new ApiError(409, "Receipt is not available for this payment yet", "RECEIPT_UNAVAILABLE");

  const pi = await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge"] });
  let charge: any = typeof pi.latest_charge === "string" ? null : pi.latest_charge;
  if (!charge && typeof pi.latest_charge === "string") {
    charge = await stripe.charges.retrieve(pi.latest_charge);
  }
  const url = charge?.receipt_url as string | undefined;
  if (!url) throw new ApiError(409, "Receipt is not available for this payment yet", "RECEIPT_UNAVAILABLE");

  await collections.payments().updateOne({ _id: payment._id }, { $set: { gatewayResponse: { ...gw, paymentIntent: paymentIntentId, receiptUrl: url } } });
  return { url };
}

export async function adminRefundOrder(orderIdRaw: string) {
  const orderId = toObjectId(orderIdRaw, "order id");
  const order = await collections.orders().findOne({ _id: orderId });
  if (!order) throw ApiError.notFound("Order not found");
  if (order.paymentStatus === "refunded") return order;
  if (order.paymentStatus !== "paid") throw new ApiError(409, "Only paid orders can be refunded", "INVALID_TRANSITION");

  const payment = await collections.payments().findOne({ orderId, status: "paid" });
  if (!payment) throw ApiError.notFound("Paid payment not found");

  const stripe = getStripe();
  let pi = (payment.gatewayResponse as any)?.paymentIntent as string | undefined;
  const sessionId = (payment.gatewayResponse as any)?.sessionId as string | undefined;
  if (!pi && sessionId) {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    pi = typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent as any)?.id;
  }
  if (!pi) throw new ApiError(409, "Payment intent not found for refund", "INVALID_TRANSITION");

  const refund = await stripe.refunds.create({ payment_intent: pi }, { idempotencyKey: `admin_refund_${orderId.toString()}` });
  const now = new Date();
  await collections.payments().updateOne({ _id: payment._id }, { $set: { status: "refunded", gatewayResponse: { ...(payment.gatewayResponse as object), refundId: refund.id } } });
  const updated = await collections.orders().findOneAndUpdate(
    { _id: orderId },
    { $set: { status: "refunded", paymentStatus: "refunded", updatedAt: now }, $push: { timeline: { status: "refunded", at: now } } },
    { returnDocument: "after" },
  );
  if (["pending", "confirmed"].includes(order.status)) {
    await collections.listings().updateOne({ _id: order.listingId, soldOrderId: order._id } as Filter<ListingDoc>, { $set: { status: "approved", updatedAt: now }, $unset: { soldOrderId: "" } });
  }
  await notify(order.buyerId, "refund_processed", "Refund processed", `Your order for "${order.listingSnapshot.title}" was refunded.`, "/dashboard/orders");
  await notify(order.sellerId, "refund_processed", "Order refunded", `Order for "${order.listingSnapshot.title}" was refunded by admin.`, "/dashboard/seller/sales");
  return updated;
}
