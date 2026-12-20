import { ObjectId, type Document } from "mongodb";
import { z } from "zod";
import { collections } from "../../config/db.js";
import { ApiError } from "../../utils/ApiError.js";
import { toObjectId } from "../../utils/objectId.js";
import { buildMeta } from "../../utils/sendResponse.js";
import { notify } from "../notification/notification.service.js";
import { adminReviewQuerySchema, createReviewSchema, myReviewQuerySchema, sellerReviewQuerySchema, testimonialsQuerySchema } from "./review.validation.js";

type CreateInput = z.infer<typeof createReviewSchema>;
type PageQuery = z.infer<typeof myReviewQuerySchema>;

export async function createReview(buyerId: string, input: CreateInput) {
  const orderId = toObjectId(input.orderId, "orderId");
  const order = await collections.orders().findOne({ _id: orderId });
  if (!order) throw ApiError.notFound("Order not found");
  if (order.buyerId.toString() !== buyerId) throw ApiError.forbidden("You do not own this order");
  if (order.status !== "delivered") throw new ApiError(409, "Only delivered orders can be reviewed", "INVALID_TRANSITION");
  if (await collections.reviews().findOne({ orderId })) throw new ApiError(409, "Order already reviewed", "ALREADY_REVIEWED");

  const doc = {
    _id: new ObjectId(),
    orderId,
    reviewerId: toObjectId(buyerId, "buyerId"),
    sellerId: order.sellerId,
    listingId: order.listingId,
    rating: input.rating,
    comment: input.comment,
    createdAt: new Date(),
  };
  await collections.reviews().insertOne(doc);
  await notify(order.sellerId, "review_received", "New review received", `You received a ${input.rating}-star review.`, "/dashboard/seller/overview");
  return doc;
}

async function paged(match: Document, query: PageQuery, extra: Document[] = []) {
  const [result] = await collections.reviews().aggregate([
    { $match: match },
    { $sort: { createdAt: -1, _id: -1 } },
    ...extra,
    { $facet: { items: [{ $skip: (query.page - 1) * query.limit }, { $limit: query.limit }], meta: [{ $count: "total" }] } },
  ]).toArray();
  const total = (result?.meta?.[0] as { total?: number } | undefined)?.total ?? 0;
  return { items: (result?.items ?? []) as Document[], meta: buildMeta(query.page, query.limit, total) };
}

export async function getMyReviews(buyerId: string, query: z.infer<typeof myReviewQuerySchema>) {
  return paged({ reviewerId: toObjectId(buyerId, "buyerId") }, query, [
    { $lookup: { from: "listings", localField: "listingId", foreignField: "_id", as: "_listing", pipeline: [{ $project: { title: 1, images: 1 } }] } },
    { $set: { listing: { $first: "$_listing" } } },
    { $project: { _listing: 0 } },
  ]);
}

export async function getSellerReviews(sellerId: string, query: z.infer<typeof sellerReviewQuerySchema>) {
  return paged({ sellerId: toObjectId(sellerId, "sellerId") }, query, [
    { $lookup: { from: "users", localField: "reviewerId", foreignField: "_id", as: "_reviewer", pipeline: [{ $project: { name: 1, image: 1 } }] } },
    { $set: { reviewer: { $first: "$_reviewer" } } },
    { $project: { _reviewer: 0 } },
  ]);
}

export async function getTestimonials(query: z.infer<typeof testimonialsQuerySchema>) {
  return collections.reviews().aggregate([
    { $match: { rating: { $gte: 4 }, comment: { $type: "string", $ne: "" } } },
    { $sort: { rating: -1, createdAt: -1, _id: -1 } },
    { $limit: query.limit },
    { $lookup: { from: "users", localField: "reviewerId", foreignField: "_id", as: "_reviewer", pipeline: [{ $project: { name: 1, image: 1 } }] } },
    { $lookup: { from: "users", localField: "sellerId", foreignField: "_id", as: "_seller", pipeline: [{ $project: { name: 1, businessName: 1 } }] } },
    { $set: { reviewer: { $first: "$_reviewer" }, seller: { $first: "$_seller" } } },
    { $project: { _reviewer: 0, _seller: 0 } },
  ]).toArray();
}

export async function adminListReviews(query: z.infer<typeof adminReviewQuerySchema>) {
  return paged({}, query, [
    { $lookup: { from: "users", localField: "reviewerId", foreignField: "_id", as: "_reviewer", pipeline: [{ $project: { name: 1, email: 1 } }] } },
    { $lookup: { from: "users", localField: "sellerId", foreignField: "_id", as: "_seller", pipeline: [{ $project: { name: 1, businessName: 1 } }] } },
    { $set: { reviewer: { $first: "$_reviewer" }, seller: { $first: "$_seller" } } },
    { $project: { _reviewer: 0, _seller: 0 } },
  ]);
}

export async function adminDeleteReview(id: string) {
  const result = await collections.reviews().deleteOne({ _id: toObjectId(id, "review id") });
  if (result.deletedCount === 0) throw ApiError.notFound("Review not found");
  return { deleted: true };
}
