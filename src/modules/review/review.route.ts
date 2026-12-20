import { Router } from "express";
import { requireBuyer, requireRole, verifyJWT } from "../../middlewares/auth.js";
import { asyncHandler } from "../../middlewares/errorHandler.js";
import { validate } from "../../middlewares/validate.js";
import { adminDeleteReviewHandler, adminReviewsHandler, createReviewHandler, myReviewsHandler, sellerReviewsHandler, testimonialsHandler } from "./review.controller.js";
import { adminReviewQuerySchema, createReviewSchema, idParamSchema, myReviewQuerySchema, sellerIdParamSchema, sellerReviewQuerySchema, testimonialsQuerySchema } from "./review.validation.js";

export const reviewRoutes = Router();
reviewRoutes.post("/", verifyJWT, requireBuyer, validate({ body: createReviewSchema }), asyncHandler(createReviewHandler));
reviewRoutes.get("/my", verifyJWT, requireBuyer, validate({ query: myReviewQuerySchema }), asyncHandler(myReviewsHandler));
reviewRoutes.get("/testimonials", validate({ query: testimonialsQuerySchema }), asyncHandler(testimonialsHandler));
reviewRoutes.get("/seller/:sellerId", validate({ params: sellerIdParamSchema, query: sellerReviewQuerySchema }), asyncHandler(sellerReviewsHandler));

export const adminReviewRoutes = Router();
adminReviewRoutes.use(verifyJWT, requireRole("admin"));
adminReviewRoutes.get("/", validate({ query: adminReviewQuerySchema }), asyncHandler(adminReviewsHandler));
adminReviewRoutes.delete("/:id", validate({ params: idParamSchema }), asyncHandler(adminDeleteReviewHandler));
