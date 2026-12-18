import { Router } from "express";
import { requireRole, verifyJWT } from "../../middlewares/auth.js";
import { asyncHandler } from "../../middlewares/errorHandler.js";
import { validate } from "../../middlewares/validate.js";
import {
  createCategoryHandler,
  deleteCategoryHandler,
  listCategoriesHandler,
  updateCategoryHandler,
} from "./category.controller.js";
import {
  categoryQuerySchema,
  createCategorySchema,
  idParamSchema,
  updateCategorySchema,
} from "./category.validation.js";

export const categoryRoutes = Router();
categoryRoutes.get("/", validate({ query: categoryQuerySchema }), asyncHandler(listCategoriesHandler));
categoryRoutes.post(
  "/",
  verifyJWT,
  requireRole("admin"),
  validate({ body: createCategorySchema }),
  asyncHandler(createCategoryHandler),
);
categoryRoutes.patch(
  "/:id",
  verifyJWT,
  requireRole("admin"),
  validate({ params: idParamSchema, body: updateCategorySchema }),
  asyncHandler(updateCategoryHandler),
);
categoryRoutes.delete(
  "/:id",
  verifyJWT,
  requireRole("admin"),
  validate({ params: idParamSchema }),
  asyncHandler(deleteCategoryHandler),
);
