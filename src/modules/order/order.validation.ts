import { z } from "zod";

export const createOrderSchema = z.object({
  listingId: z.string().min(1),
  shippingAddress: z.string().trim().min(5).max(500),
});

export const orderQuerySchema = z.object({
  status: z.enum(["pending", "confirmed", "shipped", "delivered", "cancelled", "refunded"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(12),
});

export const adminOrderQuerySchema = orderQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  paymentStatus: z.enum(["unpaid", "paid", "failed", "refunded"]).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const idParamSchema = z.object({ id: z.string().min(1) });
export const refundRequestSchema = z.object({ reason: z.string().trim().max(500).optional() });
