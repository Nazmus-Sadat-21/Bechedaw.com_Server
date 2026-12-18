import type { NextFunction, Request, Response } from "express";
import { ApiError } from "../utils/ApiError.js";
import { sendError } from "../utils/sendResponse.js";

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    void Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new ApiError(404, `Route ${req.originalUrl} not found`, "NOT_FOUND"));
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (res.headersSent) return;

  if (error instanceof ApiError) {
    sendError(res, error.statusCode, error.message, error.code, error.errors);
    return;
  }

  if (error && typeof error === "object" && "code" in error && error.code === 11000) {
    sendError(res, 409, "A record with these values already exists", "CONFLICT");
    return;
  }

  console.error("[error]", error);
  sendError(res, 500, "Internal server error", "SERVER_ERROR");
}
