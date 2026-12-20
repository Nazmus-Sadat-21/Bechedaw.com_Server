import type { Document } from "mongodb";
import { collections } from "../../config/db.js";
import { ApiError } from "../../utils/ApiError.js";
import { toObjectId } from "../../utils/objectId.js";
import { publicListingStages } from "../../utils/publicListings.js";

export async function getWishlist(userId: string) {
  const user = await collections.users().findOne(
    { _id: toObjectId(userId, "userId") },
    { projection: { wishlist: 1 } },
  );
  const ids = user?.wishlist ?? [];
  if (ids.length === 0) return [];
  return collections
    .listings()
    .aggregate([...publicListingStages({ _id: { $in: ids } }), { $sort: { createdAt: -1, _id: -1 } }])
    .toArray();
}

export async function addToWishlist(userId: string, listingId: string) {
  const _id = toObjectId(listingId, "listingId");
  const [listing] = await collections.listings().aggregate([{ $match: { _id } }, ...publicListingStages({ _id })]).toArray();
  if (!listing) throw ApiError.notFound("Listing not found");

  await collections.users().updateOne(
    { _id: toObjectId(userId, "userId") },
    { $addToSet: { wishlist: _id } } as never,
  );
  return { listingId };
}

export async function removeFromWishlist(userId: string, listingId: string) {
  const _id = toObjectId(listingId, "listingId");
  await collections.users().updateOne(
    { _id: toObjectId(userId, "userId") },
    { $pull: { wishlist: _id } } as never,
  );
  return { listingId };
}
