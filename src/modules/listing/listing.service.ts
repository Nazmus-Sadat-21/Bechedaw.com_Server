import type { Document } from "mongodb";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { collections } from "../../config/db.js";
import type { AuthUser } from "../../middlewares/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { toObjectId } from "../../utils/objectId.js";
import { containsRegex } from "../../utils/regex.js";
import { buildMeta } from "../../utils/sendResponse.js";
import { decorateListingStages, publicListingStages } from "../../utils/publicListings.js";
import { notify } from "../notification/notification.service.js";
import {
  adminListingQuerySchema,
  createListingSchema,
  listingQuerySchema,
  sellerListingQuerySchema,
  updateListingSchema,
} from "./listing.validation.js";

export type ListingQuery = z.infer<typeof listingQuerySchema>;
type CreateInput = z.infer<typeof createListingSchema>;
type UpdateInput = z.infer<typeof updateListingSchema>;
type SellerQuery = z.infer<typeof sellerListingQuerySchema>;
type AdminQuery = z.infer<typeof adminListingQuerySchema>;

const SORTS: Record<ListingQuery["sort"], Document> = {
  newest: { createdAt: -1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  popular: { views: -1 },
};
const PUBLIC_STATUS = new Set(["approved", "active"]);
const LOCKED = ["confirmed", "shipped", "delivered"] as const;

async function ensureCategory(id: string) {
  const category = await collections.categories().findOne({ _id: toObjectId(id, "categoryId") });
  if (!category || category.isActive === false) throw ApiError.notFound("Category not found");
}

function priceRange(query: ListingQuery) {
  if (query.minPrice !== undefined && query.maxPrice !== undefined && query.minPrice > query.maxPrice) {
    throw new ApiError(400, "minPrice cannot be greater than maxPrice", "VALIDATION_ERROR", [
      { field: "minPrice", message: "minPrice cannot be greater than maxPrice" },
    ]);
  }
  if (query.minPrice === undefined && query.maxPrice === undefined) return undefined;
  const price: Document = {};
  if (query.minPrice !== undefined) price.$gte = query.minPrice;
  if (query.maxPrice !== undefined) price.$lte = query.maxPrice;
  return price;
}

function sameValue(a: unknown, b: unknown) {
  if (a instanceof ObjectId || b instanceof ObjectId) return String(a) === String(b);
  return JSON.stringify(a) === JSON.stringify(b);
}

export async function browseListings(query: ListingQuery) {
  const match: Document = {};
  if (query.search) match.title = containsRegex(query.search);
  if (query.category) match.categoryId = toObjectId(query.category, "category");
  if (query.condition) match.condition = query.condition;
  if (query.location) match.location = containsRegex(query.location);
  const price = priceRange(query);
  if (price) match.price = price;

  const [result] = await collections.listings().aggregate([
    ...publicListingStages(match),
    { $sort: { ...SORTS[query.sort], _id: 1 } },
    { $facet: { items: [{ $skip: (query.page - 1) * query.limit }, { $limit: query.limit }], meta: [{ $count: "total" }] } },
  ]).toArray();

  const total = (result?.meta?.[0] as { total?: number } | undefined)?.total ?? 0;
  return { items: (result?.items ?? []) as Document[], meta: buildMeta(query.page, query.limit, total) };
}

export async function getFeaturedListings(limit: number) {
  return collections.listings().aggregate([
    ...publicListingStages({ isFeatured: true }),
    { $sort: { createdAt: -1, _id: 1 } },
    { $limit: limit },
  ]).toArray();
}

export async function getListingById(id: string, viewer?: AuthUser) {
  const _id = toObjectId(id, "listing id");
  const raw = await collections.listings().findOne({ _id, isDeleted: { $ne: true } });
  if (!raw) throw ApiError.notFound("Listing not found");

  const privileged = viewer?.role === "admin" || viewer?.id === raw.sellerId.toString();
  const stages = privileged ? [{ $match: { _id } }, ...decorateListingStages] : publicListingStages({ _id });
  const [listing] = await collections.listings().aggregate(stages).toArray();
  if (!listing) throw ApiError.notFound("Listing not found");

  if (!privileged && PUBLIC_STATUS.has(raw.status)) {
    await collections.listings().updateOne({ _id }, { $inc: { views: 1 } });
  }
  return listing;
}

export async function listSellerListings(sellerId: string, query: SellerQuery) {
  const match: Document = { sellerId: toObjectId(sellerId, "sellerId"), isDeleted: { $ne: true } };
  if (query.status) match.status = query.status;
  if (query.search) match.title = containsRegex(query.search);

  const [result] = await collections.listings().aggregate([
    { $match: match },
    { $sort: { createdAt: -1, _id: -1 } },
    { $facet: { items: [{ $skip: (query.page - 1) * query.limit }, { $limit: query.limit }], meta: [{ $count: "total" }] } },
  ]).toArray();
  const total = (result?.meta?.[0] as { total?: number } | undefined)?.total ?? 0;
  return { items: (result?.items ?? []) as Document[], meta: buildMeta(query.page, query.limit, total) };
}

export async function createListing(sellerId: string, input: CreateInput) {
  await ensureCategory(input.categoryId);
  const now = new Date();
  const doc = {
    _id: new ObjectId(),
    ...input,
    categoryId: toObjectId(input.categoryId, "categoryId"),
    sellerId: toObjectId(sellerId, "sellerId"),
    status: "pending" as const,
    isFeatured: false,
    views: 0,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
  };
  await collections.listings().insertOne(doc);
  return doc;
}

async function hasLockedOrders(listingId: ObjectId) {
  return (await collections.orders().countDocuments({ listingId, status: { $in: [...LOCKED] } })) > 0;
}

export async function updateListing(id: string, sellerId: string, patch: UpdateInput) {
  const _id = toObjectId(id, "listing id");
  const listing = await collections.listings().findOne({ _id, isDeleted: { $ne: true } });
  if (!listing) throw ApiError.notFound("Listing not found");
  if (listing.sellerId.toString() !== sellerId) throw ApiError.forbidden("You do not own this listing");
  if (listing.status === "sold") throw new ApiError(409, "Sold listings cannot be edited", "INVALID_TRANSITION");

  const changedKeys = (Object.keys(patch) as (keyof UpdateInput)[]).filter((k) => {
    const next = k === "categoryId" ? String(patch[k]) : (patch as any)[k];
    const prev = k === "categoryId" ? String((listing as any)[k]) : (listing as any)[k];
    return !sameValue(next, prev);
  });

  if (changedKeys.length === 0) return listing;

  if (await hasLockedOrders(_id)) {
    const locked = new Set(["price", "categoryId", "condition"]);
    if (changedKeys.some((k) => locked.has(k))) {
      throw new ApiError(409, "Cannot change price/category/condition after an order is confirmed", "LISTING_HAS_ORDERS");
    }
  }

  if (patch.categoryId && changedKeys.includes("categoryId")) await ensureCategory(patch.categoryId);
  const contentChanged = changedKeys.some((k) => ["title", "description", "images", "price", "categoryId", "condition", "location"].includes(k));
  const nextStatus = contentChanged && (listing.status === "approved" || listing.status === "rejected") ? "pending" : listing.status;

  const $set: Document = { updatedAt: new Date(), status: nextStatus };
  for (const k of changedKeys) $set[k] = k === "categoryId" ? toObjectId(patch[k] as string, "categoryId") : (patch as any)[k];
  if (nextStatus === "pending") $set.rejectionNote = undefined;

  const updated = await collections.listings().findOneAndUpdate({ _id }, { $set }, { returnDocument: "after" });
  if (!updated) throw ApiError.notFound("Listing not found");
  return updated;
}

export async function deleteListing(id: string, sellerId: string) {
  const _id = toObjectId(id, "listing id");
  const listing = await collections.listings().findOne({ _id, isDeleted: { $ne: true } });
  if (!listing) throw ApiError.notFound("Listing not found");
  if (listing.sellerId.toString() !== sellerId) throw ApiError.forbidden("You do not own this listing");

  const hasOrders = (await collections.orders().countDocuments({ listingId: _id })) > 0;
  if (hasOrders) await collections.listings().updateOne({ _id }, { $set: { isDeleted: true, updatedAt: new Date() } });
  else await collections.listings().deleteOne({ _id });
  await collections.users().updateMany({ wishlist: _id }, { $pull: { wishlist: _id } } as never);
  return { deleted: true, softDeleted: hasOrders };
}

export async function adminListListings(query: AdminQuery) {
  const match: Document = { isDeleted: { $ne: true } };
  if (query.status) match.status = query.status;
  if (query.category) match.categoryId = toObjectId(query.category, "category");
  if (query.sellerId) match.sellerId = toObjectId(query.sellerId, "sellerId");
  if (query.search) match.title = containsRegex(query.search);

  const sort: Document =
    query.sort === "price_asc"
      ? { price: 1, _id: -1 }
      : query.sort === "price_desc"
        ? { price: -1, _id: -1 }
        : { createdAt: -1, _id: -1 };

  const [result] = await collections.listings().aggregate([
    { $match: match },
    { $sort: sort },
    { $lookup: { from: "users", localField: "sellerId", foreignField: "_id", as: "_seller", pipeline: [{ $project: { name: 1, email: 1, businessName: 1 } }] } },
    { $lookup: { from: "categories", localField: "categoryId", foreignField: "_id", as: "_category", pipeline: [{ $project: { name: 1 } }] } },
    { $set: { seller: { $first: "$_seller" }, category: { $first: "$_category" } } },
    { $project: { _seller: 0, _category: 0 } },
    { $facet: { items: [{ $skip: (query.page - 1) * query.limit }, { $limit: query.limit }], meta: [{ $count: "total" }] } },
  ]).toArray();
  const total = (result?.meta?.[0] as { total?: number } | undefined)?.total ?? 0;
  return { items: (result?.items ?? []) as Document[], meta: buildMeta(query.page, query.limit, total) };
}

export async function adminUpdateListingStatus(id: string, status: "approved" | "rejected", rejectionNote?: string) {
  const _id = toObjectId(id, "listing id");
  const listing = await collections.listings().findOne({ _id, isDeleted: { $ne: true } });
  if (!listing) throw ApiError.notFound("Listing not found");
  if (listing.status !== "pending") throw new ApiError(409, "Only pending listings can be reviewed", "INVALID_TRANSITION");

  const $set: Document = { status, updatedAt: new Date() };
  if (status === "rejected") $set.rejectionNote = rejectionNote || "Rejected by admin";
  else $set.rejectionNote = undefined;

  const updated = await collections.listings().findOneAndUpdate({ _id }, { $set }, { returnDocument: "after" });
  await notify(
    listing.sellerId,
    status === "approved" ? "listing_approved" : "listing_rejected",
    status === "approved" ? "Listing approved" : "Listing rejected",
    status === "approved" ? `Your listing "${listing.title}" is now live.` : `Your listing "${listing.title}" was rejected.`,
    "/dashboard/seller/listings",
  );
  return updated;
}

export async function adminFeatureListing(id: string, isFeatured: boolean) {
  const _id = toObjectId(id, "listing id");
  const listing = await collections.listings().findOne({ _id, isDeleted: { $ne: true } });
  if (!listing) throw ApiError.notFound("Listing not found");
  if (isFeatured && listing.status !== "approved") {
    throw new ApiError(409, "Only approved listings can be featured", "INVALID_TRANSITION");
  }
  return collections.listings().findOneAndUpdate({ _id }, { $set: { isFeatured, updatedAt: new Date() } }, { returnDocument: "after" });
}

export async function adminDeleteListing(id: string) {
  const _id = toObjectId(id, "listing id");
  const listing = await collections.listings().findOne({ _id });
  if (!listing) throw ApiError.notFound("Listing not found");
  const hasOrders = (await collections.orders().countDocuments({ listingId: _id })) > 0;
  if (hasOrders) await collections.listings().updateOne({ _id }, { $set: { isDeleted: true, updatedAt: new Date() } });
  else await collections.listings().deleteOne({ _id });
  await collections.users().updateMany({ wishlist: _id }, { $pull: { wishlist: _id } } as never);
  return { deleted: true, softDeleted: hasOrders };
}
