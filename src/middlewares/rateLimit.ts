import { rateLimit } from "express-rate-limit";
import { sendError } from "../utils/sendResponse.js";

// SEC-09: /ai/chat 20 req/min/IP, /contact 5 req/min/IP.
const common = {
  standardHeaders: "draft-7" as const,
  legacyHeaders: false,
  handler: (_req: unknown, res: Parameters<typeof sendError>[0], _next: unknown, _options: unknown): void => {
    sendError(res, 429, "Too many requests, please try again later", "RATE_LIMITED");
  },
};

export const aiRateLimiter = rateLimit({ ...common, windowMs: 60_000, limit: 20 });
export const contactRateLimiter = rateLimit({ ...common, windowMs: 60_000, limit: 5 });
