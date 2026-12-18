import { Router } from "express";
import { asyncHandler } from "../../middlewares/errorHandler.js";
import { validate } from "../../middlewares/validate.js";
import { listCategoriesHandler } from "./category.controller.js";
import { categoryQuerySchema } from "./category.validation.js";

export const categoryRoutes = Router();
categoryRoutes.get("/", validate({ query: categoryQuerySchema }), asyncHandler(listCategoriesHandler));
