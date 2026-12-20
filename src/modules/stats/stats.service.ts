import { ObjectId, type Document } from "mongodb";
import { collections } from "../../config/db.js";
import { PUBLIC_LISTING_MATCH } from "../../utils/publicListings.js";
import { toObjectId } from "../../utils/objectId.js";

const TZ = "Asia/Dhaka";
const num = (v: unknown) => (typeof v === "number" ? v : 0);

async function countBy(collection: "listings" | "users" | "orders" | "categories", match: object) {
  const [row] = await collections[collection]().aggregate([{ $match: match }, { $count: "total" }]).toArray();
  return (row as { total?: number } | undefined)?.total ?? 0;
}

export async function publicStats() {
  const [activeListings, verifiedSellers, completedOrders, categories] = await Promise.all([
    countBy("listings", PUBLIC_LISTING_MATCH),
    countBy("users", { role: "seller", sellerStatus: "approved", isBanned: { $ne: true } }),
    countBy("orders", { status: "delivered" }),
    countBy("categories", { isActive: true }),
  ]);
  return { activeListings, verifiedSellers, completedOrders, categories };
}

export async function getMyStats(userId: string) {
  const _id = toObjectId(userId, "userId");
  const [ordersAgg, reviewsAgg, wishlistAgg] = await Promise.all([
    collections.orders().aggregate([
      { $match: { buyerId: _id } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalOrders: { $sum: 1 },
                totalSpent: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] } },
              },
            },
          ],
          recentOrders: [{ $sort: { createdAt: -1, _id: -1 } }, { $limit: 5 }],
          monthlySpending: [
            { $match: { paymentStatus: "paid" } },
            { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: TZ } }, total: { $sum: "$amount" }, orders: { $sum: 1 } } },
            { $sort: { _id: 1 } },
            { $project: { _id: 0, month: "$_id", total: 1, orders: 1 } },
          ],
        },
      },
    ]).toArray(),
    collections.reviews().aggregate([
      { $match: { reviewerId: _id } },
      { $sort: { createdAt: -1, _id: -1 } },
      { $limit: 5 },
      { $lookup: { from: "listings", localField: "listingId", foreignField: "_id", as: "_listing", pipeline: [{ $project: { title: 1 } }] } },
      { $set: { listing: { $first: "$_listing" } } },
      { $project: { _listing: 0 } },
    ]).toArray(),
    collections.users().aggregate([
      { $match: { _id } },
      { $project: { _id: 0, wishlistCount: { $size: { $ifNull: ["$wishlist", []] } } } },
    ]).toArray(),
  ]);

  const o = (ordersAgg[0] as any) ?? {};
  const totals = (o.totals?.[0] as any) ?? {};
  return {
    totalOrders: num(totals.totalOrders),
    totalSpent: num(totals.totalSpent),
    wishlistCount: num((wishlistAgg[0] as any)?.wishlistCount),
    recentOrders: o.recentOrders ?? [],
    recentReviews: reviewsAgg,
    monthlySpending: o.monthlySpending ?? [],
  };
}

export async function getSellerStats(sellerId: string) {
  const _id = toObjectId(sellerId, "sellerId");
  const [listingsAgg, ordersAgg] = await Promise.all([
    collections.listings().aggregate([
      { $match: { sellerId: _id, isDeleted: { $ne: true } } },
      {
        $facet: {
          distribution: [
            {
              $group: {
                _id: null,
                approved: { $sum: { $cond: [{ $in: ["$status", ["approved", "active"]] }, 1, 0] } },
                pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
                sold: { $sum: { $cond: [{ $eq: ["$status", "sold"] }, 1, 0] } },
              },
            },
          ],
        },
      },
    ]).toArray(),
    collections.orders().aggregate([
      { $match: { sellerId: _id } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                ordersReceived: { $sum: 1 },
                revenue: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] } },
                pendingShipments: { $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, 1, 0] } },
              },
            },
          ],
          monthly: [
            { $match: { paymentStatus: "paid" } },
            { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: TZ } }, revenue: { $sum: "$amount" }, orders: { $sum: 1 } } },
            { $sort: { _id: 1 } },
            { $project: { _id: 0, month: "$_id", revenue: 1, orders: 1 } },
          ],
          recentOrders: [{ $sort: { createdAt: -1, _id: -1 } }, { $limit: 5 }],
        },
      },
    ]).toArray(),
  ]);

  const dist = ((listingsAgg[0] as any)?.distribution?.[0] as any) ?? {};
  const o = (ordersAgg[0] as any) ?? {};
  const totals = (o.totals?.[0] as any) ?? {};
  return {
    listingDistribution: { approved: num(dist.approved), pending: num(dist.pending), sold: num(dist.sold) },
    ordersReceived: num(totals.ordersReceived),
    revenue: num(totals.revenue),
    pendingShipments: num(totals.pendingShipments),
    monthlyRevenue: o.monthly ?? [],
    recentOrders: o.recentOrders ?? [],
  };
}

export async function getAdminStats() {
  const [usersAgg, listingsAgg, ordersAgg, categoriesAgg, applicationsAgg] = await Promise.all([
    collections.users().aggregate([
      { $facet: {
        totals: [{ $group: { _id: null, users: { $sum: 1 }, sellersPending: { $sum: { $cond: [{ $eq: ["$sellerStatus", "pending"] }, 1, 0] } }, sellersApproved: { $sum: { $cond: [{ $and: [{ $eq: ["$role", "seller"] }, { $eq: ["$sellerStatus", "approved"] }] }, 1, 0] } } } }],
      } },
    ]).toArray(),
    collections.listings().aggregate([
      { $match: { isDeleted: { $ne: true } } },
      { $facet: {
        byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        monthly: [{ $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: TZ } }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }, { $project: { _id: 0, month: "$_id", count: 1 } }],
      } },
    ]).toArray(),
    collections.orders().aggregate([
      { $facet: {
        totals: [{ $group: { _id: null, orders: { $sum: 1 }, revenue: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] } } } }],
        monthly: [{ $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: TZ } }, orders: { $sum: 1 }, revenue: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] } } } }, { $sort: { _id: 1 } }, { $project: { _id: 0, month: "$_id", orders: 1, revenue: 1 } }],
      } },
    ]).toArray(),
    collections.categories().aggregate([
      { $lookup: { from: "listings", localField: "_id", foreignField: "categoryId", as: "_listings", pipeline: [{ $match: { isDeleted: { $ne: true } } }] } },
      { $project: { name: 1, listings: { $size: "$_listings" }, sold: { $size: { $filter: { input: "$_listings", as: "l", cond: { $eq: ["$$l.status", "sold"] } } } } } },
      { $sort: { listings: -1, name: 1 } },
      { $limit: 8 },
    ]).toArray(),
    collections.sellerApplications().aggregate([
      { $facet: {
        pending: [{ $match: { status: "pending" } }, { $count: "total" }],
        trend: [
          { $match: { status: { $in: ["approved", "rejected"] }, reviewedAt: { $exists: true } } },
          { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$reviewedAt", timezone: TZ } }, approved: { $sum: { $cond: [{ $eq: ["$status", "approved"] }, 1, 0] } }, rejected: { $sum: { $cond: [{ $eq: ["$status", "rejected"] }, 1, 0] } } } },
          { $sort: { _id: 1 } },
          { $project: { _id: 0, month: "$_id", approved: 1, rejected: 1 } },
        ],
      } },
    ]).toArray(),
  ]);

  const users = ((usersAgg[0] as any)?.totals?.[0] as any) ?? {};
  const listingStatuses = ((listingsAgg[0] as any)?.byStatus as any[] ?? []).reduce((acc, r) => { acc[r._id] = r.count; return acc; }, {} as Record<string, number>);
  const orders = ((ordersAgg[0] as any)?.totals?.[0] as any) ?? {};
  const pendingApplications = ((applicationsAgg[0] as any)?.pending?.[0] as any)?.total ?? 0;

  return {
    totals: {
      users: num(users.users),
      sellersPending: num(users.sellersPending),
      sellersApproved: num(users.sellersApproved),
      orders: num(orders.orders),
      revenue: num(orders.revenue),
      listings: {
        pending: num(listingStatuses.pending),
        approved: num((listingStatuses.approved ?? 0) + (listingStatuses.active ?? 0)),
        rejected: num(listingStatuses.rejected),
        sold: num(listingStatuses.sold),
      },
    },
    monthlyListings: (listingsAgg[0] as any)?.monthly ?? [],
    monthlyOrders: (ordersAgg[0] as any)?.monthly ?? [],
    popularCategories: categoriesAgg,
    pendingSellerApplications: num(pendingApplications),
    approvalTrend: (applicationsAgg[0] as any)?.trend ?? [],
  };
}
