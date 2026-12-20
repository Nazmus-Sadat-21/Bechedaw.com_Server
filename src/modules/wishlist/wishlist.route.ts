import { Router } from "express";
import { requireBuyer, verifyJWT } from "../../middlewares/auth.js";
import { asyncHandler } from "../../middlewares/errorHandler.js";
import { validate } from "../../middlewares/validate.js";
import { addWishlistHandler, getWishlistHandler, removeWishlistHandler } from "./wishlist.controller.js";
import { listingIdParamSchema } from "./wishlist.validation.js";

export const wishlistRoutes = Router();
wishlistRoutes.use(verifyJWT, requireBuyer);
wishlistRoutes.get("/", asyncHandler(getWishlistHandler));
wishlistRoutes.post("/:listingId", validate({ params: listingIdParamSchema }), asyncHandler(addWishlistHandler));
wishlistRoutes.delete("/:listingId", validate({ params: listingIdParamSchema }), asyncHandler(removeWishlistHandler));
