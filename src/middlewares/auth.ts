import type { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { ObjectId } from "mongodb";
import { collections } from "../config/db.js";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";

export interface AuthUser {
  id: string;
  email: string;
  role: "admin" | "user" | "seller";
  sellerStatus?: "pending" | "approved" | "rejected";
  isBanned: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const JWKS = createRemoteJWKSet(new URL(`${env.CLIENT_URL}/api/auth/jwks`));

// SEC-04: role/status/ban always re-read from MongoDB, never from token claims.
export async function resolveUserFromToken(token: string): Promise<AuthUser> {
  const { payload } = await jwtVerify(token, JWKS, {
    issuer: env.CLIENT_URL,
    audience: env.CLIENT_URL,
  });
  const userId = payload.sub ?? (payload as Record<string, unknown>).id;
  if (typeof userId !== "string" || !ObjectId.isValid(userId)) {
    throw new ApiError(401, "Invalid authentication token", "UNAUTHENTICATED");
  }
  const user = await collections.users().findOne({ _id: new ObjectId(userId) });
  if (!user) throw new ApiError(401, "User not found", "UNAUTHENTICATED");
  if (user.isBanned) throw new ApiError(403, "Your account has been suspended", "ACCOUNT_BANNED");
  return {
    id: user._id.toString(),
    email: user.email,
    role: user.role,
    sellerStatus: user.sellerStatus,
    isBanned: Boolean(user.isBanned),
  };
}

// Public routes: invalid/absent token is silently ignored.
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) {
    try {
      req.user = await resolveUserFromToken(header.slice(7));
    } catch {
      // ignore
    }
  }
  next();
}
