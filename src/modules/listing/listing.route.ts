import { Router } from "express";
import { optionalAuth, requireApprovedSeller, requireRole, verifyJWT } from "../../middlewares/auth.js";
import { asyncHandler } from "../../middlewares/errorHandler.js";
import { validate } from "../../middlewares/validate.js";
import {
  adminDeleteHandler,
  adminFeatureHandler,
  adminListingsHandler,
  adminStatusHandler,
  browseListingsHandler,
  createListingHandler,
  deleteListingHandler,
  featuredListingsHandler,
  listingDetailHandler,
  sellerListingsHandler,
  updateListingHandler,
} from "./listing.controller.js";
import {
  adminListingQuerySchema,
  adminStatusSchema,
  createListingSchema,
  featuredQuerySchema,
  featureSchema,
  idParamSchema,
  listingQuerySchema,
  sellerListingQuerySchema,
  updateListingSchema,
} from "./listing.validation.js";

export const listingRoutes = Router();
listingRoutes.get("/", optionalAuth, validate({ query: listingQuerySchema }), asyncHandler(browseListingsHandler));
listingRoutes.get("/featured", validate({ query: featuredQuerySchema }), asyncHandler(featuredListingsHandler));
listingRoutes.get("/:id", optionalAuth, validate({ params: idParamSchema }), asyncHandler(listingDetailHandler));
listingRoutes.post("/", verifyJWT, requireApprovedSeller, validate({ body: createListingSchema }), asyncHandler(createListingHandler));
listingRoutes.patch("/:id", verifyJWT, requireApprovedSeller, validate({ params: idParamSchema, body: updateListingSchema }), asyncHandler(updateListingHandler));
listingRoutes.delete("/:id", verifyJWT, requireApprovedSeller, validate({ params: idParamSchema }), asyncHandler(deleteListingHandler));

export const sellerListingRoutes = Router();
sellerListingRoutes.use(verifyJWT, requireApprovedSeller);
sellerListingRoutes.get("/", validate({ query: sellerListingQuerySchema }), asyncHandler(sellerListingsHandler));

export const adminListingRoutes = Router();
adminListingRoutes.use(verifyJWT, requireRole("admin"));
adminListingRoutes.get("/", validate({ query: adminListingQuerySchema }), asyncHandler(adminListingsHandler));
adminListingRoutes.patch("/:id/status", validate({ params: idParamSchema, body: adminStatusSchema }), asyncHandler(adminStatusHandler));
adminListingRoutes.patch("/:id/feature", validate({ params: idParamSchema, body: featureSchema }), asyncHandler(adminFeatureHandler));
adminListingRoutes.delete("/:id", validate({ params: idParamSchema }), asyncHandler(adminDeleteHandler));
