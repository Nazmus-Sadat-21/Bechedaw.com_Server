import { Router } from "express";
import { asyncHandler } from "../../middlewares/errorHandler.js";
import { publicStatsHandler } from "./stats.controller.js";

export const statsRoutes = Router();
statsRoutes.get("/public", asyncHandler(publicStatsHandler));
