import { z } from "zod";

export const LISTING_CONDITIONS = ["new", "like-new", "used", "refurbished"] as const;
const condition = z.enum(LISTING_CONDITIONS);
const image = z.string().url();

const base = {
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(4000),
  images: z.array(image).min(1).max(8),
  price: z.number().int().min(100).max(999999),
  categoryId: z.string().min(1),
  condition,
  location: z.string().trim().min(2).max(120),
};

export const listingQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
  condition: condition.optional(),
  location: z.string().trim().max(100).optional(),
  sort: z.enum(["newest", "price_asc", "price_desc", "popular"]).default("newest"),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(12),
});

export const featuredQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(50).default(8),
});

export const sellerListingQuerySchema = z.object({
  status: z.enum(["pending", "approved", "rejected", "sold"]).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(12),
});

export const adminListingQuerySchema = sellerListingQuerySchema.extend({
  sellerId: z.string().optional(),
  category: z.string().optional(),
  sort: z.enum(["newest", "price_asc", "price_desc"]).default("newest"),
});

export const createListingSchema = z.object(base);
export const updateListingSchema = z.object(base).partial().refine((v) => Object.keys(v).length > 0, {
  message: "At least one field is required",
});

export const adminStatusSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  rejectionNote: z.string().trim().max(500).optional(),
});

export const featureSchema = z.object({ isFeatured: z.boolean() });
export const idParamSchema = z.object({ id: z.string().min(1) });
