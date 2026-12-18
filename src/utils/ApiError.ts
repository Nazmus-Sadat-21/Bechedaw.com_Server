export interface FieldError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly errors: FieldError[];

  constructor(
    statusCode: number,
    message: string,
    code = "SERVER_ERROR",
    errors: FieldError[] = [],
  ) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = code;
    this.errors = errors;
    Error.captureStackTrace?.(this, ApiError);
  }

  static badRequest(message = "Validation failed", errors: FieldError[] = []): ApiError {
    return new ApiError(400, message, "VALIDATION_ERROR", errors);
  }

  static unauthenticated(message = "Authentication required"): ApiError {
    return new ApiError(401, message, "UNAUTHENTICATED");
  }

  static forbidden(message = "You do not have permission", code = "FORBIDDEN"): ApiError {
    return new ApiError(403, message, code);
  }

  static notFound(message = "Resource not found"): ApiError {
    return new ApiError(404, message, "NOT_FOUND");
  }

  static conflict(message = "Conflict", code = "INVALID_TRANSITION"): ApiError {
    return new ApiError(409, message, code);
  }
}
