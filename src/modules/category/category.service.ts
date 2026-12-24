import { ObjectId } from "mongodb";
import { collections } from "../../config/db.js";
import { ApiError } from "../../utils/ApiError.js";
import { toObjectId } from "../../utils/objectId.js";
import { PUBLIC_LISTING_MATCH } from "../../utils/publicListings.js";
import type { z } from "zod";
import { createCategorySchema, updateCategorySchema } from "./category.validation.js";

type CreateInput = z.infer<typeof createCategorySchema>;
type UpdateInput = z.infer<typeof updateCategorySchema>;

export async function listCategories(mode: "active" | "all" = "active") {
  const match = mode === "active" ? { isActive: true } : {};
  return collections
    .categories()
    .aggregate([
      { $match: match },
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

export async function createCategory(input: CreateInput) {
  if (await collections.categories().findOne({ name: input.name })) {
    throw new ApiError(409, "Category name already exists", "CONFLICT");
  }
  const doc = {
    _id: new ObjectId(),
    name: input.name,
    description: input.description,
    image: input.image,
    isActive: input.isActive,
    createdAt: new Date(),
  };
  await collections.categories().insertOne(doc);
  return doc;
}

export async function updateCategory(id: string, patch: UpdateInput) {
  const updated = await collections
    .categories()
    .findOneAndUpdate({ _id: toObjectId(id, "category id") }, { $set: patch }, { returnDocument: "after" });
  if (!updated) throw ApiError.notFound("Category not found");
  return updated;
}

// BR-15: categories with attached listings cannot be deleted.
export async function deleteCategory(id: string) {
  const _id = toObjectId(id, "category id");
  if ((await collections.listings().countDocuments({ categoryId: _id })) > 0) {
    throw new ApiError(409, "Category is in use by listings", "CATEGORY_IN_USE");
  }
  const result = await collections.categories().deleteOne({ _id });
  if (result.deletedCount === 0) throw ApiError.notFound("Category not found");
  return { success: true };
}
