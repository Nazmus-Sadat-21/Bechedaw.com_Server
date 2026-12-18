import { ObjectId } from "mongodb";
import { ApiError } from "./ApiError.js";

export function toObjectId(value: string, field = "id"): ObjectId {
  if (typeof value !== "string" || !ObjectId.isValid(value)) {
    throw new ApiError(400, `Invalid ${field}`, "VALIDATION_ERROR", [
      { field, message: "Must be a valid ObjectId" },
    ]);
  }
  return new ObjectId(value);
}
