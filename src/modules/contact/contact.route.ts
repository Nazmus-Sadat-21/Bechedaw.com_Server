import { Router } from "express";
import { asyncHandler } from "../../middlewares/errorHandler.js";
import { contactRateLimiter } from "../../middlewares/rateLimit.js";
import { validate } from "../../middlewares/validate.js";
import { contactHandler } from "./contact.controller.js";
import { contactSchema } from "./contact.validation.js";

export const contactRoutes = Router();
contactRoutes.post("/", contactRateLimiter, validate({ body: contactSchema }), asyncHandler(contactHandler));
