import { z } from "zod";
export const listingIdParamSchema = z.object({ listingId: z.string().min(1) });
