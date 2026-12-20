import { z } from "zod";

export const createReviewSchema = z.object({
  orderId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5).max(500),
});

const pageSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(12),
});

export const myReviewQuerySchema = pageSchema;
export const adminReviewQuerySchema = pageSchema;
export const sellerReviewQuerySchema = pageSchema;
export const testimonialsQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(20).default(6),
});
export const sellerIdParamSchema = z.object({ sellerId: z.string().min(1) });
export const idParamSchema = z.object({ id: z.string().min(1) });
