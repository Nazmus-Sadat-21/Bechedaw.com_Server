import type { Request, Response } from "express";
import { sendCreated, sendSuccess } from "../../utils/sendResponse.js";
import {
  adminDeleteListing,
  adminFeatureListing,
  adminListListings,
  adminUpdateListingStatus,
  browseListings,
  createListing,
  deleteListing,
  getFeaturedListings,
  getListingById,
  listSellerListings,
  updateListing,
  type ListingQuery,
} from "./listing.service.js";
import {
  adminListingQuerySchema,
  adminStatusSchema,
  createListingSchema,
  featuredQuerySchema,
  featureSchema,
  idParamSchema,
  sellerListingQuerySchema,
  updateListingSchema,
} from "./listing.validation.js";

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

export async function sellerListingsHandler(req: Request, res: Response) {
  const query = sellerListingQuerySchema.parse(req.validated.query ?? req.query);
  const { items, meta } = await listSellerListings(req.user!.id, query);
  sendSuccess(res, items, undefined, meta);
}

export async function createListingHandler(req: Request, res: Response) {
  const input = createListingSchema.parse(req.validated.body ?? req.body);
  sendCreated(res, await createListing(req.user!.id, input), "Listing created");
}

export async function updateListingHandler(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.validated.params ?? req.params);
  const patch = updateListingSchema.parse(req.validated.body ?? req.body);
  sendSuccess(res, await updateListing(id, req.user!.id, patch), "Listing updated");
}

export async function deleteListingHandler(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.validated.params ?? req.params);
  sendSuccess(res, await deleteListing(id, req.user!.id), "Listing deleted");
}

export async function adminListingsHandler(req: Request, res: Response) {
  const query = adminListingQuerySchema.parse(req.validated.query ?? req.query);
  const { items, meta } = await adminListListings(query);
  sendSuccess(res, items, undefined, meta);
}

export async function adminStatusHandler(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.validated.params ?? req.params);
  const body = adminStatusSchema.parse(req.validated.body ?? req.body);
  sendSuccess(res, await adminUpdateListingStatus(id, body.status, body.rejectionNote), "Listing status updated");
}

export async function adminFeatureHandler(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.validated.params ?? req.params);
  const body = featureSchema.parse(req.validated.body ?? req.body);
  sendSuccess(res, await adminFeatureListing(id, body.isFeatured), "Listing updated");
}

export async function adminDeleteHandler(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.validated.params ?? req.params);
  sendSuccess(res, await adminDeleteListing(id), "Listing removed");
}
