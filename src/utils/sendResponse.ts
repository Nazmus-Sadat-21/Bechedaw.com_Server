import type { Response } from "express";
import type { FieldError } from "./ApiError.js";

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  [key: string]: unknown;
}

export type Meta = PageMeta | Record<string, unknown>;

function envelope<T>(
  success: boolean,
  data?: T,
  message?: string,
  meta?: Meta,
  code?: string,
  errors?: FieldError[],
): Record<string, unknown> {
  return {
    success,
    ...(message ? { message } : {}),
    ...(data !== undefined ? { data } : {}),
    ...(meta ? { meta } : {}),
    ...(code ? { code } : {}),
    ...(errors && errors.length ? { errors } : {}),
  };
}

export function sendSuccess<T>(res: Response, data: T, message?: string, meta?: Meta) {
  return res.status(200).json(envelope(true, data, message, meta));
}

export function sendCreated<T>(res: Response, data: T, message?: string) {
  return res.status(201).json(envelope(true, data, message));
}

export function sendError(
  res: Response,
  statusCode: number,
  message: string,
  code: string,
  errors?: FieldError[],
) {
  return res.status(statusCode).json(envelope(false, undefined, message, undefined, code, errors));
}

export function buildMeta(page: number, limit: number, total: number, extra: Meta = {}): PageMeta {
  return { page, limit, total, totalPages: Math.ceil(total / limit), ...extra };
}
