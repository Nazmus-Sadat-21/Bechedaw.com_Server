import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/sendResponse.js";
import { publicStats } from "./stats.service.js";

export async function publicStatsHandler(_req: Request, res: Response) {
  sendSuccess(res, await publicStats());
}
