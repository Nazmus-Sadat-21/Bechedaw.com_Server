import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/sendResponse.js";
import { chat } from "./ai.service.js";
import { chatSchema } from "./ai.validation.js";

export async function chatHandler(req: Request, res: Response) {
  const input = chatSchema.parse(req.validated.body ?? req.body);
  sendSuccess(res, await chat(input));
}
