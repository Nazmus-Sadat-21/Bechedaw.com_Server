import { z } from "zod";

export const shippingAddressSchema = z.object({
  fullName: z.string().trim().min(2).max(60),
  phone: z.string().trim().min(7).max(30),
  address: z.string().trim().min(5).max(200),
  city: z.string().trim().min(2).max(60),
  postalCode: z.string().trim().max(20).optional().or(z.literal("")),
});

export const createOrderSchema = z.object({
  listingId: z.string().min(1),
  shippingAddress: shippingAddressSchema,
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
  date: z.iso.date().optional(),
  sort: z.enum(["newest", "oldest"]).default("newest"),
});

export const idParamSchema = z.object({ id: z.string().min(1) });
export const refundRequestSchema = z.object({ reason: z.string().trim().max(500).optional() });