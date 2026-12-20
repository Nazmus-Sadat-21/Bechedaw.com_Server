import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/sendResponse.js";
import { addToWishlist, getWishlist, removeFromWishlist } from "./wishlist.service.js";
import { listingIdParamSchema } from "./wishlist.validation.js";

export async function getWishlistHandler(req: Request, res: Response) {
  sendSuccess(res, await getWishlist(req.user!.id));
}

export async function addWishlistHandler(req: Request, res: Response) {
  const { listingId } = listingIdParamSchema.parse(req.validated.params ?? req.params);
  sendSuccess(res, await addToWishlist(req.user!.id, listingId), "Added to wishlist");
}

export async function removeWishlistHandler(req: Request, res: Response) {
  const { listingId } = listingIdParamSchema.parse(req.validated.params ?? req.params);
  sendSuccess(res, await removeFromWishlist(req.user!.id, listingId), "Removed from wishlist");
}
