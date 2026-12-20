import { ApiError } from "./ApiError.js";
import type { OrderStatus } from "../config/db.js";

const ORDER: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["shipped", "refunded"],
  shipped: ["delivered", "refunded"],
  delivered: ["refunded"],
  cancelled: [],
  refunded: [],
};

export function assertOrderTransition(from: OrderStatus, to: OrderStatus) {
  if (from === to || !ORDER[from].includes(to)) {
    throw new ApiError(409, `Invalid order transition: ${from} -> ${to}`, "INVALID_TRANSITION");
  }
}

export function assertTransition<T extends string>(from: T, to: T, allowed: readonly T[], label: string) {
  if (from === to || !allowed.includes(to)) {
    throw new ApiError(409, `Invalid ${label} transition: ${from} -> ${to}`, "INVALID_TRANSITION");
  }
}
