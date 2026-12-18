import { z } from "zod";

// SEC-06: whitelist only; role/email/isBanned/sellerStatus/wishlist are NEVER accepted.
export const updateMeSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  image: z.string().trim().optional(),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(300).optional(),
  businessName: z.string().trim().max(100).optional(),
  businessDescription: z.string().trim().max(500).optional(),
});

export const banSchema = z.object({ isBanned: z.boolean() });

export const adminUserQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  role: z.enum(["admin", "user", "seller"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export const idParamSchema = z.object({ id: z.string().min(1) });
