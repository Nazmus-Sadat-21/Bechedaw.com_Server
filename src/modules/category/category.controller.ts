import type { Request, Response } from "express";
import { z } from "zod";
import { sendCreated, sendSuccess } from "../../utils/sendResponse.js";
import { categoryQuerySchema, createCategorySchema, updateCategorySchema } from "./category.validation.js";
import { createCategory, deleteCategory, listCategories, updateCategory } from "./category.service.js";

export async function listCategoriesHandler(req: Request, res: Response) {
  const query = req.validated.query as z.infer<typeof categoryQuerySchema>;
  sendSuccess(res, await listCategories(query.active));
}

export async function createCategoryHandler(req: Request, res: Response) {
  const input = req.validated.body as z.infer<typeof createCategorySchema>;
  sendCreated(res, await createCategory(input), "Category created");
}

export async function updateCategoryHandler(req: Request, res: Response) {
  const { id } = req.validated.params as { id: string };
  const patch = req.validated.body as z.infer<typeof updateCategorySchema>;
  sendSuccess(res, await updateCategory(id, patch), "Category updated");
}

export async function deleteCategoryHandler(req: Request, res: Response) {
  const { id } = req.validated.params as { id: string };
  sendSuccess(res, await deleteCategory(id), "Category deleted");
}
