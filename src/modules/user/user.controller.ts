import type { Request, Response } from "express";
import type { z } from "zod";
import { sendSuccess } from "../../utils/sendResponse.js";
import {
  getMe,
  getUserDetails,
  listUsers,
  promoteToSeller,
  setBan,
  updateMe,
} from "./user.service.js";
import { adminUserQuerySchema, banSchema, updateMeSchema } from "./user.validation.js";

export async function getMeHandler(req: Request, res: Response) {
  sendSuccess(res, await getMe(req.user!.id));
}

export async function updateMeHandler(req: Request, res: Response) {
  const input = req.validated.body as z.infer<typeof updateMeSchema>;
  sendSuccess(res, await updateMe(req.user!.id, input, req.user!.role));
}

export async function listUsersHandler(req: Request, res: Response) {
  const query = req.validated.query as z.infer<typeof adminUserQuerySchema>;
  const { items, meta } = await listUsers(query);
  sendSuccess(res, items, undefined, meta);
}

export async function getUserHandler(req: Request, res: Response) {
  const { id } = req.validated.params as { id: string };
  sendSuccess(res, await getUserDetails(id));
}

export async function banHandler(req: Request, res: Response) {
  const { id } = req.validated.params as { id: string };
  const { isBanned } = req.validated.body as z.infer<typeof banSchema>;
  sendSuccess(res, await setBan(req.user!.id, id, isBanned));
}

export async function promoteHandler(req: Request, res: Response) {
  const { id } = req.validated.params as { id: string };
  sendSuccess(res, await promoteToSeller(req.user!.id, id));
}
