import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/sendResponse.js";
import { getAdminStats, getMyStats, getSellerStats, publicStats } from "./stats.service.js";

export async function publicStatsHandler(_req: Request, res: Response) {
  sendSuccess(res, await publicStats());
}

export async function myStatsHandler(req: Request, res: Response) {
  sendSuccess(res, await getMyStats(req.user!.id));
}

export async function sellerStatsHandler(req: Request, res: Response) {
  sendSuccess(res, await getSellerStats(req.user!.id));
}

export async function adminStatsHandler(_req: Request, res: Response) {
  sendSuccess(res, await getAdminStats());
}
