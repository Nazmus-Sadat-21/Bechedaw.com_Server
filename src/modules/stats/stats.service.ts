import { collections } from "../../config/db.js";
import { PUBLIC_LISTING_MATCH } from "../../utils/publicListings.js";

async function countBy(collection: "listings" | "users" | "orders" | "categories", match: object) {
  const [row] = await collections[collection]()
    .aggregate([{ $match: match }, { $count: "total" }])
    .toArray();
  return (row as { total?: number } | undefined)?.total ?? 0;
}

// UC-40 / Challenge 4: all numbers come from aggregation pipelines.
export async function publicStats() {
  const [activeListings, verifiedSellers, completedOrders, categories] = await Promise.all([
    countBy("listings", PUBLIC_LISTING_MATCH),
    countBy("users", { role: "seller", sellerStatus: "approved", isBanned: { $ne: true } }),
    countBy("orders", { status: "delivered" }),
    countBy("categories", { isActive: true }),
  ]);
  return { activeListings, verifiedSellers, completedOrders, categories };
}
