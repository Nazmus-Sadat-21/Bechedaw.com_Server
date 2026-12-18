import type { Request, Response } from "express";
import type { z } from "zod";
import { sendSuccess } from "../../utils/sendResponse.js";
import {
  listNotifications,
  markAllRead,
  markRead,
} from "./notification.service.js";
import { idParamSchema, listQuerySchema } from "./notification.validation.js";

export async function listHandler(req: Request, res: Response) {
  const query = req.validated.query as z.infer<typeof listQuerySchema>;
  const { items, unread, meta } = await listNotifications(req.user!.id, query);
  sendSuccess(res, { items, unread }, undefined, meta);
}

export async function markReadHandler(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.validated.params ?? req.params);
  sendSuccess(res, await markRead(req.user!.id, id));
}

export async function markAllReadHandler(req: Request, res: Response) {
  sendSuccess(res, await markAllRead(req.user!.id));
}
