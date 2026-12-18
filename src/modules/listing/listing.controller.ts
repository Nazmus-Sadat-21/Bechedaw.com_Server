import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/sendResponse.js";
import {
  browseListings,
  getFeaturedListings,
  getListingById,
  type ListingQuery,
} from "./listing.service.js";
import { featuredQuerySchema, idParamSchema } from "./listing.validation.js";

export async function browseListingsHandler(req: Request, res: Response) {
  const { items, meta } = await browseListings(req.validated.query as ListingQuery);
  sendSuccess(res, items, undefined, meta);
}

export async function featuredListingsHandler(req: Request, res: Response) {
  const query = featuredQuerySchema.parse(req.validated.query ?? req.query);
  sendSuccess(res, await getFeaturedListings(query.limit));
}

export async function listingDetailHandler(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.validated.params ?? req.params);
  sendSuccess(res, await getListingById(id, req.user));
}
