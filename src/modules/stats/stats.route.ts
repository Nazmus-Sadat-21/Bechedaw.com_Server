import { Router } from "express";
import { requireApprovedSeller, requireRole, verifyJWT } from "../../middlewares/auth.js";
import { asyncHandler } from "../../middlewares/errorHandler.js";
import { adminStatsHandler, publicStatsHandler, sellerStatsHandler } from "./stats.controller.js";

export const statsRoutes = Router();
statsRoutes.get("/public", asyncHandler(publicStatsHandler));

export const sellerStatsRoutes = Router();
sellerStatsRoutes.get("/", verifyJWT, requireApprovedSeller, asyncHandler(sellerStatsHandler));

export const adminStatsRoutes = Router();
adminStatsRoutes.get("/", verifyJWT, requireRole("admin"), asyncHandler(adminStatsHandler));
