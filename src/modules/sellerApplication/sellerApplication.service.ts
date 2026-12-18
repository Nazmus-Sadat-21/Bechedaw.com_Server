import { ObjectId, type Document } from "mongodb";
import { z } from "zod";
import { collections, type SellerApplicationDoc } from "../../config/db.js";
import { ApiError } from "../../utils/ApiError.js";
import { toObjectId } from "../../utils/objectId.js";
import { containsRegex } from "../../utils/regex.js";
import { buildMeta } from "../../utils/sendResponse.js";
import { notify } from "../notification/notification.service.js";
import { toPublicUser } from "../user/user.service.js";
import {
  applicationInputSchema,
  applicationQuerySchema,
  sellerQuerySchema,
} from "./sellerApplication.validation.js";

type ApplicationInput = z.infer<typeof applicationInputSchema>;
type ApplicationQuery = z.infer<typeof applicationQuerySchema>;
type SellerQuery = z.infer<typeof sellerQuerySchema>;

// SEC-08: nidOrDocument is only ever returned to owner or admin.
function toApplication(doc: SellerApplicationDoc) {
  return {
    _id: doc._id,
    userId: doc.userId.toString(),
    businessName: doc.businessName,
    businessDescription: doc.businessDescription,
    nidOrDocument: doc.nidOrDocument,
    status: doc.status,
    reviewNote: doc.reviewNote,
    createdAt: doc.createdAt,
  };
}

export async function submitApplication(
  userId: string,
  role: string,
  sellerStatus: string | undefined,
  input: ApplicationInput,
) {
  const _id = toObjectId(userId, "userId");
  if (role === "seller" && sellerStatus === "approved") {
    throw new ApiError(409, "You are already an approved seller", "CONFLICT");
  }
  if (await collections.sellerApplications().findOne({ userId: _id, status: "pending" })) {
    throw new ApiError(409, "An application is already pending", "APPLICATION_PENDING");
  }

  const doc: SellerApplicationDoc = {
    _id: new ObjectId(),
    userId: _id,
    businessName: input.businessName,
    businessDescription: input.businessDescription,
    nidOrDocument: input.nidOrDocument,
    status: "pending",
    createdAt: new Date(),
  };
  await collections.sellerApplications().insertOne(doc);
  if (role === "seller" && sellerStatus === "rejected") {
    await collections.users().updateOne({ _id }, { $set: { sellerStatus: "pending" } });
  }
  return toApplication(doc);
}

export async function getMyApplication(userId: string) {
  const doc = await collections
    .sellerApplications()
    .findOne({ userId: toObjectId(userId, "userId") }, { sort: { createdAt: -1 } });
  return doc ? toApplication(doc) : null;
}

export async function listApplications(query: ApplicationQuery) {
  const filter: Document = query.status ? { status: query.status } : {};
  const [docs, total] = await Promise.all([
    collections
      .sellerApplications()
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .toArray(),
    collections.sellerApplications().countDocuments(filter),
  ]);
  return { items: docs.map(toApplication), meta: buildMeta(query.page, query.limit, total) };
}

export async function reviewApplication(id: string, status: "approved" | "rejected", note: string | undefined, adminId: string) {
  const _id = toObjectId(id, "application id");
  const application = await collections.sellerApplications().findOne({ _id });
  if (!application) throw ApiError.notFound("Application not found");
  if (application.status !== "pending") {
    throw new ApiError(409, "Only pending applications can be reviewed", "INVALID_TRANSITION");
  }

  const updated = await collections.sellerApplications().findOneAndUpdate(
    { _id },
    {
      $set: {
        status,
        reviewNote: note,
        reviewedBy: toObjectId(adminId, "admin id"),
        reviewedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  );

  const userUpdate: Document =
    status === "approved"
      ? {
          role: "seller",
          sellerStatus: "approved",
          businessName: application.businessName,
          businessDescription: application.businessDescription,
        }
      : { role: "seller", sellerStatus: "rejected" };
  await collections.users().updateOne({ _id: application.userId }, { $set: userUpdate });

  await notify(
    application.userId,
    status === "approved" ? "seller_approved" : "seller_rejected",
    status === "approved" ? "Seller account approved" : "Seller application rejected",
    status === "approved"
      ? "You can now create listings on Bechedaw."
      : note || "Your application was not approved. You may reapply.",
    "/seller",
  );
  return toApplication(updated!);
}

export async function listSellers(query: SellerQuery) {
  const filter: Document = { role: "seller" };
  if (query.sellerStatus) filter.sellerStatus = query.sellerStatus;
  if (query.search) filter.name = containsRegex(query.search);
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

export async function getSellerDetails(id: string) {
  const _id = toObjectId(id, "seller id");
  const seller = await collections.users().findOne({ _id, role: "seller" });
  if (!seller) throw ApiError.notFound("Seller not found");
  const listings = await collections.listings().find({ sellerId: _id }).sort({ createdAt: -1 }).toArray();
  const [summary] = await collections
    .orders()
    .aggregate([
      { $match: { sellerId: _id, paymentStatus: "paid" } },
      { $group: { _id: null, sales: { $sum: 1 }, revenue: { $sum: "$amount" } } },
    ])
    .toArray();
  const stats = summary as { sales?: number; revenue?: number } | undefined;
  return {
    ...toPublicUser(seller),
    listings,
    sales: { count: stats?.sales ?? 0, revenue: stats?.revenue ?? 0 },
  };
}

export async function suspendSeller(id: string, suspended: boolean) {
  const _id = toObjectId(id, "seller id");
  const seller = await collections.users().findOne({ _id, role: "seller" });
  if (!seller) throw ApiError.notFound("Seller not found");
  const updated = await collections
    .users()
    .findOneAndUpdate({ _id }, { $set: { isBanned: suspended } }, { returnDocument: "after" });
  if (suspended) await collections.sessions().deleteMany({ userId: _id });
  return toPublicUser(updated!);
}
