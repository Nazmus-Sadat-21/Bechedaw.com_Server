import type { Request, Response } from "express";
import { z } from "zod";
import { sendSuccess } from "../../utils/sendResponse.js";
import { categoryQuerySchema } from "./category.validation.js";
import { listCategories } from "./category.service.js";

export async function listCategoriesHandler(req: Request, res: Response) {
  const query = req.validated.query as z.infer<typeof categoryQuerySchema>;
  sendSuccess(res, await listCategories(query.active));
}
