import type { Document } from "mongodb";
import { z } from "zod";
import { collections } from "../../config/db.js";
import type { AuthUser } from "../../middlewares/auth.js";
import { ApiError } from "../../utils/ApiError.js";
import { toObjectId } from "../../utils/objectId.js";
import { containsRegex } from "../../utils/regex.js";
import { decorateListingStages, publicListingStages } from "../../utils/publicListings.js";
import { buildMeta } from "../../utils/sendResponse.js";
import { listingQuerySchema } from "./listing.validation.js";

export type ListingQuery = z.infer<typeof listingQuerySchema>;

const SORTS: Record<NonNullable<ListingQuery["sort"]>, Document> = {
  newest: { createdAt: -1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  popular: { views: -1 },
};

export async function browseListings(query: ListingQuery) {
  if (query.minPrice !== undefined && query.maxPrice !== undefined && query.minPrice > query.maxPrice) {
    throw new ApiError(400, "minPrice cannot be greater than maxPrice", "VALIDATION_ERROR");
  }

  const match: Document = {};
  if (query.search) match.title = containsRegex(query.search);
  if (query.category) match.categoryId = toObjectId(query.category, "category");
  if (query.condition) match.condition = query.condition;
  if (query.location) match.location = containsRegex(query.location);
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const price: Document = {};
    if (query.minPrice !== undefined) price.$gte = query.minPrice;
    if (query.maxPrice !== undefined) price.$lte = query.maxPrice;
    match.price = price;
  }

  const [result] = await collections
    .listings()
    .aggregate([
      ...publicListingStages(match),
      { $sort: { ...SORTS[query.sort], _id: 1 } },
      {
        $facet: {
          items: [{ $skip: (query.page - 1) * query.limit }, { $limit: query.limit }],
          meta: [{ $count: "total" }],
        },
      },
    ])
    .toArray();

  const total = (result?.meta?.[0] as { total?: number } | undefined)?.total ?? 0;
  return {
    items: (result?.items ?? []) as Document[],
    meta: buildMeta(query.page, query.limit, total),
  };
}

export async function getFeaturedListings(limit: number) {
  return collections
    .listings()
    .aggregate([
      ...publicListingStages({ isFeatured: true }),
      { $sort: { createdAt: -1, _id: 1 } },
      { $limit: limit },
    ])
    .toArray();
}

export async function getListingById(id: string, viewer?: AuthUser) {
  const _id = toObjectId(id, "listing id");
  const raw = await collections.listings().findOne({ _id });
  if (!raw) throw ApiError.notFound("Listing not found");

  const privileged = viewer?.role === "admin" || viewer?.id === raw.sellerId.toString();
  const stages: Document[] = privileged
    ? [{ $match: { _id } }, ...decorateListingStages]
    : publicListingStages({ _id });

  const [listing] = await collections.listings().aggregate(stages).toArray();
  if (!listing) throw ApiError.notFound("Listing not found");

  if (!privileged) await collections.listings().updateOne({ _id }, { $inc: { views: 1 } });
  return listing;
}
