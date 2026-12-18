import type { NextFunction, Request, Response } from "express";
import { ZodError, type ZodType } from "zod";
import { ApiError } from "../utils/ApiError.js";

export interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

declare global {
  namespace Express {
    interface Request {
      validated: { body: unknown; query: unknown; params: unknown };
    }
  }
}

// SEC-06: parse and whitelist; never spread raw req.body into MongoDB.
export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result: { body: unknown; query: unknown; params: unknown } = {
      body: req.body,
      query: req.query,
      params: req.params,
    };

    for (const key of ["body", "query", "params"] as const) {
      const schema = schemas[key];
      if (!schema) continue;
      try {
        result[key] = schema.parse(req[key]);
      } catch (error) {
        if (error instanceof ZodError) {
          next(
            new ApiError(
              422,
              "Validation failed",
              "VALIDATION_ERROR",
              error.issues.map((issue) => ({
                field: issue.path.join(".") || key,
                message: issue.message,
              })),
            ),
          );
          return;
        }
        next(error);
        return;
      }
    }

    req.validated = result;
    if (schemas.body) req.body = result.body;
    next();
  };
}
