import { Router, type NextFunction, type Request, type Response } from "express";
import { requireRole, verifyJWT } from "../../middlewares/auth.js";
import { asyncHandler } from "../../middlewares/errorHandler.js";
import { validate } from "../../middlewares/validate.js";
import { ApiError } from "../../utils/ApiError.js";
import {
  listApplicationsHandler,
  listSellersHandler,
  myHandler,
  reviewHandler,
  sellerDetailsHandler,
  submitHandler,
  suspendHandler,
} from "./sellerApplication.controller.js";
import {
  applicationInputSchema,
  applicationQuerySchema,
  idParamSchema,
  reviewSchema,
  sellerQuerySchema,
  suspendSchema,
} from "./sellerApplication.validation.js";

// UC-08/09: users and unapproved sellers may apply; admins and approved sellers may not.
const requireApplicant = (req: Request, _res: Response, next: NextFunction): void => {
  const user = req.user!;
  if (user.role === "admin") {
    next(ApiError.forbidden("Admin accounts cannot apply to sell"));
    return;
  }
  if (user.role === "seller" && user.sellerStatus === "approved") {
    next(new ApiError(409, "Already an approved seller", "CONFLICT"));
    return;
  }
  next();
};

export const sellerApplicationRoutes = Router();
sellerApplicationRoutes.use(verifyJWT);
sellerApplicationRoutes.post(
  "/",
  requireApplicant,
  validate({ body: applicationInputSchema }),
  asyncHandler(submitHandler),
);
sellerApplicationRoutes.get("/my", asyncHandler(myHandler));

export const adminApplicationRoutes = Router();
adminApplicationRoutes.use(verifyJWT, requireRole("admin"));
adminApplicationRoutes.get(
  "/",
  validate({ query: applicationQuerySchema }),
  asyncHandler(listApplicationsHandler),
);
adminApplicationRoutes.patch(
  "/:id/review",
  validate({ params: idParamSchema, body: reviewSchema }),
  asyncHandler(reviewHandler),
);

export const adminSellerRoutes = Router();
adminSellerRoutes.use(verifyJWT, requireRole("admin"));
adminSellerRoutes.get("/", validate({ query: sellerQuerySchema }), asyncHandler(listSellersHandler));
adminSellerRoutes.get("/:id", validate({ params: idParamSchema }), asyncHandler(sellerDetailsHandler));
adminSellerRoutes.patch(
  "/:id/suspend",
  validate({ params: idParamSchema, body: suspendSchema }),
  asyncHandler(suspendHandler),
);
