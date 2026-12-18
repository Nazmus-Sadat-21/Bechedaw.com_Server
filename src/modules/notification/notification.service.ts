import { ObjectId } from "mongodb";
import { collections } from "../../config/db.js";
import { ApiError } from "../../utils/ApiError.js";
import { toObjectId } from "../../utils/objectId.js";
import { buildMeta } from "../../utils/sendResponse.js";
import { z } from "zod";
import { listQuerySchema } from "./notification.validation.js";

type ListQuery = z.infer<typeof listQuerySchema>;

// UC-50: notification failures must never roll back the business action.
export async function notify(
  userId: string | ObjectId,
  type: string,
  title: string,
  message: string,
  link?: string,
): Promise<void> {
  try {
    await collections.notifications().insertOne({
      _id: new ObjectId(),
      userId: typeof userId === "string" ? toObjectId(userId, "userId") : userId,
      type,
      title,
      message,
      link,
      isRead: false,
      createdAt: new Date(),
    });
  } catch (error) {
    console.warn("[notify] skipped:", (error as Error).message);
  }
}

export async function listNotifications(userId: string, query: ListQuery) {
  const owner = toObjectId(userId, "userId");
  const [items, unread, total] = await Promise.all([
    collections
      .notifications()
      .find({ userId: owner })
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .toArray(),
    collections.notifications().countDocuments({ userId: owner, isRead: false }),
    collections.notifications().countDocuments({ userId: owner }),
  ]);
  return { items, unread, meta: buildMeta(query.page, query.limit, total) };
}

export async function markRead(userId: string, id: string) {
  const updated = await collections.notifications().findOneAndUpdate(
    { _id: toObjectId(id, "notification id"), userId: toObjectId(userId, "userId") },
    { $set: { isRead: true } },
    { returnDocument: "after" },
  );
  if (!updated) throw ApiError.notFound("Notification not found");
  return updated;
}

export async function markAllRead(userId: string) {
  const result = await collections.notifications().updateMany(
    { userId: toObjectId(userId, "userId"), isRead: false },
    { $set: { isRead: true } },
  );
  return { updated: result.modifiedCount };
}
