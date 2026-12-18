import { z } from "zod";

export const listingQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
  condition: z.enum(["new", "like-new", "used", "refurbished"]).optional(),
  location: z.string().trim().max(100).optional(),
  sort: z.enum(["newest", "price_asc", "price_desc", "popular"]).default("newest"),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(12),
});

export const featuredQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(50).default(8),
});

export const idParamSchema = z.object({ id: z.string().min(1) });
