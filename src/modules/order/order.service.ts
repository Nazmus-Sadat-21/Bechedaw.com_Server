import { ObjectId, type Document } from "mongodb";
import { z } from "zod";
import { collections } from "../../config/db.js";
import type { AuthUser } from "../../middlewares/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { toObjectId } from "../../utils/objectId.js";
import { containsRegex } from "../../utils/regex.js";
import { buildMeta } from "../../utils/sendResponse.js";
import { assertOrderTransition } from "../../utils/transitions.js";
import { notify } from "../notification/notification.service.js";
import { adminOrderQuerySchema, createOrderSchema, orderQuerySchema } from "./order.validation.js";

type CreateInput = z.infer<typeof createOrderSchema>;
type Query = z.infer<typeof orderQuerySchema>;
type AdminQuery = z.infer<typeof adminOrderQuerySchema>;

function orderOwnerGuard(order: { buyerId: ObjectId; sellerId: ObjectId }, user: AuthUser) {
  const ok = order.buyerId.toString() === user.id || order.sellerId.toString() === user.id || user.role === "admin";
  if (!ok) throw ApiError.forbidden("You do not have access to this order");
}

export async function createOrder(buyerId: string, input: CreateInput) {
  const listingId = toObjectId(input.listingId, "listingId");
  const listing = await collections.listings().findOne({ _id: listingId, isDeleted: { $ne: true } });
  if (!listing) throw ApiError.notFound("Listing not found");
  if (listing.status === "sold") throw new ApiError(409, "Listing is no longer available", "LISTING_UNAVAILABLE");
  if (!["approved", "active"].includes(listing.status)) throw ApiError.notFound("Listing not found");
  const seller = await collections.users().findOne({ _id: listing.sellerId }, { projection: { isBanned: 1 } });
  if (!seller || seller.isBanned) throw ApiError.notFound("Listing not found");
  if (listing.sellerId.toString() === buyerId) throw ApiError.forbidden("You cannot buy your own listing");

  const buyerObj = toObjectId(buyerId, "buyerId");
  const existing = await collections.orders().findOne({ buyerId: buyerObj, listingId, status: "pending", paymentStatus: "unpaid" });
  if (existing) return existing;

  const now = new Date();
  const shippingAddress = {
    fullName: input.shippingAddress.fullName.trim(),
    phone: input.shippingAddress.phone.trim(),
    address: input.shippingAddress.address.trim(),
    city: input.shippingAddress.city.trim(),
    ...(input.shippingAddress.postalCode?.trim() ? { postalCode: input.shippingAddress.postalCode.trim() } : {}),
  };
  const doc = {
    _id: new ObjectId(),
    buyerId: buyerObj,
    sellerId: listing.sellerId,
    listingId,
    listingSnapshot: { title: listing.title, image: listing.images?.[0], price: listing.price },
    amount: listing.price,
    status: "pending" as const,
    paymentStatus: "unpaid" as const,
    shippingAddress,
    timeline: [{ status: "pending" as const, at: now }],
    createdAt: now,
    updatedAt: now,
  };
  await collections.orders().insertOne(doc);
  return doc;
}

export async function listMyOrders(buyerId: string, query: Query) {
  const match: Document = { buyerId: toObjectId(buyerId, "buyerId") };
  if (query.status) match.status = query.status;
  const [result] = await collections.orders().aggregate([
    { $match: match },
    { $sort: { createdAt: -1, _id: -1 } },
    { $facet: { items: [{ $skip: (query.page - 1) * query.limit }, { $limit: query.limit }], meta: [{ $count: "total" }] } },
  ]).toArray();
  const total = (result?.meta?.[0] as { total?: number } | undefined)?.total ?? 0;
  return { items: (result?.items ?? []) as Document[], meta: buildMeta(query.page, query.limit, total) };
}

export async function getOrderById(id: string, user: AuthUser) {
  const order = await collections.orders().findOne({ _id: toObjectId(id, "order id") });
  if (!order) throw ApiError.notFound("Order not found");
  orderOwnerGuard(order, user);
  return order;
}

export async function cancelOrder(id: string, buyerId: string) {
  const _id = toObjectId(id, "order id");
  const order = await collections.orders().findOne({ _id });
  if (!order) throw ApiError.notFound("Order not found");
  if (order.buyerId.toString() !== buyerId) throw ApiError.forbidden("You do not own this order");
  if (!(order.status === "pending" && (order.paymentStatus === "unpaid" || order.paymentStatus === "failed"))) {
    throw new ApiError(409, "Only unpaid pending orders can be cancelled", "INVALID_TRANSITION");
  }
  assertOrderTransition(order.status, "cancelled");
  const now = new Date();
  return collections.orders().findOneAndUpdate(
    { _id },
    { $set: { status: "cancelled", updatedAt: now }, $push: { timeline: { status: "cancelled", at: now } } },
    { returnDocument: "after" },
  );
}

export async function requestRefund(id: string, buyerId: string, reason?: string) {
  const _id = toObjectId(id, "order id");
  const order = await collections.orders().findOne({ _id });
  if (!order) throw ApiError.notFound("Order not found");
  if (order.buyerId.toString() !== buyerId) throw ApiError.forbidden("You do not own this order");
  if (order.paymentStatus !== "paid") throw new ApiError(409, "Refund can only be requested for paid orders", "INVALID_TRANSITION");
  const updated = await collections.orders().findOneAndUpdate(
    { _id },
    { $set: { refundRequest: { reason, at: new Date() }, updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  await notify(order.sellerId, "refund_requested", "Refund requested", `Buyer requested refund for order ${order._id.toString()}.`, "/dashboard/seller/sales");
  return updated;
}

export async function listSellerSales(sellerId: string, query: Query) {
  const match: Document = { sellerId: toObjectId(sellerId, "sellerId") };
  if (query.status) match.status = query.status;
  const [result] = await collections.orders().aggregate([
    { $match: match },
    { $sort: { createdAt: -1, _id: -1 } },
    { $facet: { items: [{ $skip: (query.page - 1) * query.limit }, { $limit: query.limit }], meta: [{ $count: "total" }] } },
  ]).toArray();
  const total = (result?.meta?.[0] as { total?: number } | undefined)?.total ?? 0;
  return { items: (result?.items ?? []) as Document[], meta: buildMeta(query.page, query.limit, total) };
}

export async function shipOrder(id: string, sellerId: string) {
  const _id = toObjectId(id, "order id");
  const order = await collections.orders().findOne({ _id });
  if (!order) throw ApiError.notFound("Order not found");
  if (order.sellerId.toString() !== sellerId) throw ApiError.forbidden("You do not own this sale");
  if (!(order.status === "confirmed" && order.paymentStatus === "paid")) {
    throw new ApiError(409, "Only paid confirmed orders can be shipped", "INVALID_TRANSITION");
  }
  assertOrderTransition(order.status, "shipped");
  const now = new Date();
  const updated = await collections.orders().findOneAndUpdate(
    { _id },
    { $set: { status: "shipped", updatedAt: now }, $push: { timeline: { status: "shipped", at: now } } },
    { returnDocument: "after" },
  );
  await notify(order.buyerId, "order_shipped", "Order shipped", `Your order for "${order.listingSnapshot.title}" was shipped.`, "/dashboard/orders");
  return updated;
}

export async function deliverOrder(id: string, user: AuthUser) {
  const _id = toObjectId(id, "order id");
  const order = await collections.orders().findOne({ _id });
  if (!order) throw ApiError.notFound("Order not found");
  const isBuyer = order.buyerId.toString() === user.id;
  const isSeller = order.sellerId.toString() === user.id;
  if (!isBuyer && !isSeller) throw ApiError.forbidden("You do not have access to this order");
  if (order.status !== "shipped") throw new ApiError(409, "Only shipped orders can be delivered", "INVALID_TRANSITION");
  assertOrderTransition(order.status, "delivered");
  const now = new Date();
  const updated = await collections.orders().findOneAndUpdate(
    { _id },
    { $set: { status: "delivered", updatedAt: now }, $push: { timeline: { status: "delivered", at: now } } },
    { returnDocument: "after" },
  );
  const target = isBuyer ? order.sellerId : order.buyerId;
  await notify(target, "order_delivered", "Order delivered", `Order for "${order.listingSnapshot.title}" was marked delivered.`, isBuyer ? "/dashboard/seller/sales" : "/dashboard/orders");
  return updated;
}

// Dates are displayed in Asia/Dhaka (UTC+6, no DST), so day boundaries match the UI and stats.
const DAY_MS = 24 * 60 * 60 * 1000;
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

function dayBounds(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, date) - DHAKA_OFFSET_MS);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

export async function adminListOrders(query: AdminQuery) {
  const match: Document = {};
  if (query.status) match.status = query.status;
  if (query.paymentStatus) match.paymentStatus = query.paymentStatus;
  if (query.date) {
    const { start, end } = dayBounds(query.date);
    match.createdAt = { $gte: start, $lt: end };
  } else if (query.from || query.to) {
    match.createdAt = {};
    if (query.from) (match.createdAt as Document).$gte = dayBounds(query.from.toISOString().slice(0, 10)).start;
    if (query.to) (match.createdAt as Document).$lt = dayBounds(query.to.toISOString().slice(0, 10)).end;
  }
  if (query.search) match["listingSnapshot.title"] = containsRegex(query.search);

  const sort = query.sort === "oldest" ? { createdAt: 1, _id: 1 } : { createdAt: -1, _id: -1 };
  const [result] = await collections.orders().aggregate([
    { $match: match },
    { $sort: sort },
    { $lookup: { from: "users", localField: "buyerId", foreignField: "_id", as: "_buyer", pipeline: [{ $project: { name: 1, email: 1 } }] } },
    { $lookup: { from: "users", localField: "sellerId", foreignField: "_id", as: "_seller", pipeline: [{ $project: { name: 1, email: 1, businessName: 1 } }] } },
    { $set: { buyer: { $first: "$_buyer" }, seller: { $first: "$_seller" } } },
    { $project: { _buyer: 0, _seller: 0 } },
    { $facet: { items: [{ $skip: (query.page - 1) * query.limit }, { $limit: query.limit }], meta: [{ $count: "total" }] } },
  ]).toArray();
  const total = (result?.meta?.[0] as { total?: number } | undefined)?.total ?? 0;
  return { items: (result?.items ?? []) as Document[], meta: buildMeta(query.page, query.limit, total) };
}
