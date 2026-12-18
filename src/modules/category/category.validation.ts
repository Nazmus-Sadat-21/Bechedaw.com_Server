import { z } from "zod";

export const categoryQuerySchema = z.object({
  active: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value !== "false"),
});
