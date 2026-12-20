import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/sendResponse.js";
import { submitContact } from "./contact.service.js";
import { contactSchema } from "./contact.validation.js";

export async function contactHandler(req: Request, res: Response) {
  const input = contactSchema.parse(req.validated.body ?? req.body);
  sendSuccess(res, await submitContact(input), "Message received");
}
