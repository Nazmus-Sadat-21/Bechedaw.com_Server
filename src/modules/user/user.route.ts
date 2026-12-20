import { Router } from "express";
import { requireBuyer, requireRole, verifyJWT } from "../../middlewares/auth.js";
import { asyncHandler } from "../../middlewares/errorHandler.js";
import { validate } from "../../middlewares/validate.js";
import { myStatsHandler } from "../stats/stats.controller.js";
import {
  banHandler,
  getMeHandler,
  getUserHandler,
  listUsersHandler,
  promoteHandler,
  updateMeHandler,
} from "./user.controller.js";
import {
  adminUserQuerySchema,
  banSchema,
  idParamSchema,
  updateMeSchema,
} from "./user.validation.js";

export const userRoutes = Router();
userRoutes.use(verifyJWT);
userRoutes.get("/me", asyncHandler(getMeHandler));
userRoutes.patch("/me", validate({ body: updateMeSchema }), asyncHandler(updateMeHandler));
userRoutes.get("/me/stats", requireBuyer, asyncHandler(myStatsHandler));

export const adminUserRoutes = Router();
adminUserRoutes.use(verifyJWT, requireRole("admin"));
adminUserRoutes.get("/", validate({ query: adminUserQuerySchema }), asyncHandler(listUsersHandler));
adminUserRoutes.get("/:id", validate({ params: idParamSchema }), asyncHandler(getUserHandler));
adminUserRoutes.patch(
  "/:id/ban",
  validate({ params: idParamSchema, body: banSchema }),
  asyncHandler(banHandler),
);
adminUserRoutes.patch(
  "/:id/promote",
  validate({ params: idParamSchema }),
  asyncHandler(promoteHandler),
);
