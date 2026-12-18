import { collections } from "../../config/db.js";
import { PUBLIC_LISTING_MATCH } from "../../utils/publicListings.js";

export async function listCategories(activeOnly: boolean) {
  return collections
    .categories()
    .aggregate([
      { $match: activeOnly ? { isActive: true } : {} },
      {
        $lookup: {
          from: "listings",
          localField: "_id",
          foreignField: "categoryId",
          as: "_listings",
          pipeline: [{ $match: PUBLIC_LISTING_MATCH }],
        },
      },
      {
        $project: {
          name: 1,
          description: 1,
          image: 1,
          isActive: 1,
          createdAt: 1,
          listingCount: { $size: "$_listings" },
        },
      },
      { $sort: { name: 1 } },
    ])
    .toArray();
}
