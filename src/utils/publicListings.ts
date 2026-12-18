import type { Document } from "mongodb";

// UC-10..14: only approved/active, non-deleted listings from non-banned sellers.
export const PUBLIC_LISTING_MATCH: Document = {
  status: { $in: ["approved", "active"] },
  isDeleted: { $ne: true },
};

export const decorateListingStages: Document[] = [
  {
    $lookup: {
      from: "categories",
      localField: "categoryId",
      foreignField: "_id",
      as: "_category",
      pipeline: [{ $project: { _id: 1, name: 1 } }],
    },
  },
  { $set: { category: { $first: "$_category" } } },
  {
    $lookup: {
      from: "users",
      localField: "sellerId",
      foreignField: "_id",
      as: "_seller",
      pipeline: [
        {
          $lookup: {
            from: "reviews",
            localField: "_id",
            foreignField: "sellerId",
            as: "_reviews",
          },
        },
        {
          $project: {
            _id: 1,
            name: 1,
            image: 1,
            businessName: 1,
            avgRating: { $ifNull: [{ $round: [{ $avg: "$_reviews.rating" }, 1] }, 0] },
            reviewCount: { $size: "$_reviews" },
          },
        },
      ],
    },
  },
  { $set: { seller: { $first: "$_seller" } } },
  {
    $project: {
      title: 1,
      description: 1,
      images: 1,
      price: 1,
      categoryId: 1,
      category: 1,
      condition: 1,
      location: 1,
      status: 1,
      isFeatured: 1,
      views: 1,
      seller: 1,
      createdAt: 1,
      updatedAt: 1,
    },
  },
];

const hideBannedSellers: Document[] = [
  {
    $lookup: {
      from: "users",
      localField: "sellerId",
      foreignField: "_id",
      as: "_sellerCheck",
      pipeline: [{ $match: { isBanned: { $ne: true } } }],
    },
  },
  { $match: { _sellerCheck: { $ne: [] } } },
];

export function publicListingStages(extraMatch: Document = {}): Document[] {
  return [
    { $match: { ...PUBLIC_LISTING_MATCH, ...extraMatch } },
    ...hideBannedSellers,
    ...decorateListingStages,
  ];
}
