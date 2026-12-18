import { z } from "zod";

export const applicationInputSchema = z.object({
  businessName: z.string().trim().min(1).max(100),
  businessDescription: z.string().trim().min(1).max(500),
  nidOrDocument: z.string().trim().min(1).max(500),
});

export const reviewSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  note: z.string().trim().max(500).optional(),
});

const pagination = {
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
};

export const applicationQuerySchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  ...pagination,
});

export const sellerQuerySchema = z.object({
  sellerStatus: z.enum(["pending", "approved", "rejected"]).optional(),
  search: z.string().trim().max(100).optional(),
  ...pagination,
});

export const suspendSchema = z.object({ suspended: z.boolean() });
export const idParamSchema = z.object({ id: z.string().min(1) });
