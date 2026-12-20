import type { Request, Response } from "express";
import { sendCreated, sendSuccess } from "../../utils/sendResponse.js";
import { adminDeleteReview, adminListReviews, createReview, getMyReviews, getSellerReviews, getTestimonials } from "./review.service.js";
import { adminReviewQuerySchema, createReviewSchema, idParamSchema, myReviewQuerySchema, sellerIdParamSchema, sellerReviewQuerySchema, testimonialsQuerySchema } from "./review.validation.js";

export async function createReviewHandler(req: Request, res: Response) {
  const input = createReviewSchema.parse(req.validated.body ?? req.body);
  sendCreated(res, await createReview(req.user!.id, input), "Review created");
}
export async function myReviewsHandler(req: Request, res: Response) {
  const q = myReviewQuerySchema.parse(req.validated.query ?? req.query);
  const { items, meta } = await getMyReviews(req.user!.id, q);
  sendSuccess(res, items, undefined, meta);
}
export async function sellerReviewsHandler(req: Request, res: Response) {
  const { sellerId } = sellerIdParamSchema.parse(req.validated.params ?? req.params);
  const q = sellerReviewQuerySchema.parse(req.validated.query ?? req.query);
  const { items, meta } = await getSellerReviews(sellerId, q);
  sendSuccess(res, items, undefined, meta);
}
export async function testimonialsHandler(req: Request, res: Response) {
  const q = testimonialsQuerySchema.parse(req.validated.query ?? req.query);
  sendSuccess(res, await getTestimonials(q));
}
export async function adminReviewsHandler(req: Request, res: Response) {
  const q = adminReviewQuerySchema.parse(req.validated.query ?? req.query);
  const { items, meta } = await adminListReviews(q);
  sendSuccess(res, items, undefined, meta);
}
export async function adminDeleteReviewHandler(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.validated.params ?? req.params);
  sendSuccess(res, await adminDeleteReview(id), "Review deleted");
}
