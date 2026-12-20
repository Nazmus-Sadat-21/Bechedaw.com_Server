import { Router } from "express";
import { optionalAuth } from "../../middlewares/auth.js";
import { asyncHandler } from "../../middlewares/errorHandler.js";
import { aiRateLimiter } from "../../middlewares/rateLimit.js";
import { validate } from "../../middlewares/validate.js";
import { chatHandler } from "./ai.controller.js";
import { chatSchema } from "./ai.validation.js";

export const aiRoutes = Router();
aiRoutes.post("/chat", aiRateLimiter, optionalAuth, validate({ body: chatSchema }), asyncHandler(chatHandler));
