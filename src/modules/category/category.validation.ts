import { z } from "zod";

export const categoryQuerySchema = z.object({
  active: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value !== "false"),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional(),
  image: z.string().trim().optional(),
  isActive: z.boolean().default(true),
});

export const updateCategorySchema = createCategorySchema.partial();
export const idParamSchema = z.object({ id: z.string().min(1) });
