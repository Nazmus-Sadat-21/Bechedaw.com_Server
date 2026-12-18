import { Router } from "express";
import { verifyJWT } from "../../middlewares/auth.js";
import { asyncHandler } from "../../middlewares/errorHandler.js";
import { sendSuccess } from "../../utils/sendResponse.js";

export const authRoutes = Router();

// Smoke-test route: returns the DB-verified user attached by verifyJWT.
authRoutes.get(
  "/me",
  verifyJWT,
  asyncHandler(async (req, res) => sendSuccess(res, req.user)),
);
