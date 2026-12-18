import type { Request, Response } from "express";
import type { z } from "zod";
import { sendCreated, sendSuccess } from "../../utils/sendResponse.js";
import {
  getMyApplication,
  getSellerDetails,
  listApplications,
  listSellers,
  reviewApplication,
  submitApplication,
  suspendSeller,
} from "./sellerApplication.service.js";
import {
  applicationInputSchema,
  applicationQuerySchema,
  reviewSchema,
  sellerQuerySchema,
  suspendSchema,
} from "./sellerApplication.validation.js";

export async function submitHandler(req: Request, res: Response) {
  const input = req.validated.body as z.infer<typeof applicationInputSchema>;
  sendCreated(
    res,
    await submitApplication(req.user!.id, req.user!.role, req.user!.sellerStatus, input),
  );
}

export async function myHandler(req: Request, res: Response) {
  sendSuccess(res, await getMyApplication(req.user!.id));
}

export async function listApplicationsHandler(req: Request, res: Response) {
  const query = req.validated.query as z.infer<typeof applicationQuerySchema>;
  const { items, meta } = await listApplications(query);
  sendSuccess(res, items, undefined, meta);
}

export async function reviewHandler(req: Request, res: Response) {
  const { id } = req.validated.params as { id: string };
  const { status, note } = req.validated.body as z.infer<typeof reviewSchema>;
  sendSuccess(res, await reviewApplication(id, status, note, req.user!.id));
}

export async function listSellersHandler(req: Request, res: Response) {
  const query = req.validated.query as z.infer<typeof sellerQuerySchema>;
  const { items, meta } = await listSellers(query);
  sendSuccess(res, items, undefined, meta);
}

export async function sellerDetailsHandler(req: Request, res: Response) {
  const { id } = req.validated.params as { id: string };
  sendSuccess(res, await getSellerDetails(id));
}

export async function suspendHandler(req: Request, res: Response) {
  const { id } = req.validated.params as { id: string };
  const { suspended } = req.validated.body as z.infer<typeof suspendSchema>;
  sendSuccess(res, await suspendSeller(id, suspended));
}
