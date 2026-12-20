import { z } from "zod";
export const checkoutSchema = z.object({ orderId: z.string().min(1) });
export const callbackQuerySchema = z.object({ session_id: z.string().min(1) });
export const idParamSchema = z.object({ id: z.string().min(1) });
