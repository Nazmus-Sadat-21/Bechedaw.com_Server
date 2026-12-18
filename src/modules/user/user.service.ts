import type { Document } from "mongodb";
import { collections, type Role, type UserDoc } from "../../config/db.js";
import { ApiError } from "../../utils/ApiError.js";
import { toObjectId } from "../../utils/objectId.js";
import { containsRegex } from "../../utils/regex.js";
import { buildMeta } from "../../utils/sendResponse.js";
import { notify } from "../notification/notification.service.js";
import type { z } from "zod";
import { adminUserQuerySchema, updateMeSchema } from "./user.validation.js";

type UpdateInput = z.infer<typeof updateMeSchema>;
type AdminQuery = z.infer<typeof adminUserQuerySchema>;

// Client User type uses `id` (not `_id`) and must never receive wishlist/NID.
export function toPublicUser(user: UserDoc) {
  const { _id, wishlist: _w, nidOrDocument: _n, ...rest } = user;
  return { id: _id.toString(), ...rest };
}

export async function getMe(userId: string) {
  const user = await collections.users().findOne({ _id: toObjectId(userId, "userId") });
  if (!user) throw ApiError.unauthenticated("User not found");
  return toPublicUser(user);
}

export async function updateMe(userId: string, input: UpdateInput, role: Role) {
  const set: Document = {};
  for (const key of ["name", "image", "phone", "address"] as const) {
    if (input[key] !== undefined) set[key] = input[key];
  }
  if (role === "seller") {
    for (const key of ["businessName", "businessDescription"] as const) {
      if (input[key] !== undefined) set[key] = input[key];
    }
  }
  const updated = await collections
    .users()
    .findOneAndUpdate({ _id: toObjectId(userId, "userId") }, { $set: set }, { returnDocument: "after" });
  if (!updated) throw ApiError.unauthenticated("User not found");
  return toPublicUser(updated);
}

export async function listUsers(query: AdminQuery) {
  const filter: Document = {};
  if (query.search) filter.$or = [{ name: containsRegex(query.search) }, { email: containsRegex(query.search) }];
  if (query.role) filter.role = query.role;
  const [docs, total] = await Promise.all([
    collections
      .users()
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .toArray(),
    collections.users().countDocuments(filter),
  ]);
  return { items: docs.map(toPublicUser), meta: buildMeta(query.page, query.limit, total) };
}

export async function getUserDetails(id: string) {
  const _id = toObjectId(id, "user id");
  const user = await collections.users().findOne({ _id });
  if (!user) throw ApiError.notFound("User not found");
  const orders = await collections
    .orders()
    .find({ $or: [{ buyerId: _id }, { sellerId: _id }] })
    .sort({ createdAt: -1 })
    .limit(5)
    .toArray();
  return {
    ...toPublicUser(user),
    orders: orders.map((order) => ({
      ...order,
      listing: {
        _id: order.listingId.toString(),
        title: order.listingSnapshot.title,
        images: order.listingSnapshot.image ? [order.listingSnapshot.image] : [],
        price: order.amount,
      },
    })),
  };
}

export async function setBan(adminId: string, targetId: string, isBanned: boolean) {
  if (adminId === targetId) throw ApiError.forbidden("You cannot ban yourself");
  const _id = toObjectId(targetId, "user id");
  const target = await collections.users().findOne({ _id });
  if (!target) throw ApiError.notFound("User not found");
  if (target.role === "admin") throw ApiError.forbidden("Admins cannot be banned");

  const updated = await collections
    .users()
    .findOneAndUpdate({ _id }, { $set: { isBanned, updatedAt: new Date() } }, { returnDocument: "after" });
  if (isBanned) await collections.sessions().deleteMany({ userId: _id });
  return toPublicUser(updated!);
}

export async function promoteToSeller(adminId: string, targetId: string) {
  const _id = toObjectId(targetId, "user id");
  const target = await collections.users().findOne({ _id });
  if (!target) throw ApiError.notFound("User not found");
  if (target.role === "admin") throw ApiError.forbidden("Admins cannot be promoted");

  const updated = await collections.users().findOneAndUpdate(
    { _id },
    {
      $set: {
        role: "seller",
        sellerStatus: "approved",
        businessName: target.businessName ?? target.name,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  );
  await collections.sellerApplications().updateMany(
    { userId: _id, status: "pending" },
    { $set: { status: "approved", reviewedBy: toObjectId(adminId, "admin id"), reviewedAt: new Date() } },
  );
  await notify(_id, "seller_approved", "Seller account approved", "You can now list items on Bechedaw.", "/seller/listings");
  return toPublicUser(updated!);
}
