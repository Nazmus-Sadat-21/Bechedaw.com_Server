import { Router } from "express";
import { optionalAuth } from "../../middlewares/auth.js";
import { asyncHandler } from "../../middlewares/errorHandler.js";
import { validate } from "../../middlewares/validate.js";
import {
  browseListingsHandler,
  featuredListingsHandler,
  listingDetailHandler,
} from "./listing.controller.js";
import { featuredQuerySchema, idParamSchema, listingQuerySchema } from "./listing.validation.js";

export const listingRoutes = Router();
listingRoutes.get("/", optionalAuth, validate({ query: listingQuerySchema }), asyncHandler(browseListingsHandler));
listingRoutes.get("/featured", validate({ query: featuredQuerySchema }), asyncHandler(featuredListingsHandler));
listingRoutes.get("/:id", optionalAuth, validate({ params: idParamSchema }), asyncHandler(listingDetailHandler));
