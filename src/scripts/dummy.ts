/**
 * Temporary smoke-test fixture (M13 replaces this with the full seed script).
 * Idempotent: safe to run repeatedly.
 */
import { collections, connectDB, disconnectDB, type Role } from "../config/db.js";
import { env } from "../config/env.js";

const categories = [
  { name: "Electronics", description: "Phones, laptops, cameras and gadgets" },
  { name: "Furniture", description: "Chairs, tables, sofas and decor" },
  { name: "Vehicles", description: "Bikes, motorcycles and cars" },
  { name: "Books", description: "Fiction, academic and used books" },
  { name: "Fashion", description: "Clothes, shoes and accessories" },
  { name: "Home Appliances", description: "Kitchen and household appliances" },
];

const people: Array<{ email: string; name: string; role: Role; businessName?: string }> = [
  { email: env.SEED_ADMIN_EMAIL, name: "Bechedaw Admin", role: "admin" },
  {
    email: env.SEED_SELLER_EMAIL,
    name: "Rahim Seller",
    role: "seller",
    businessName: "Rahim's Pre-Loved Store",
  },
  { email: env.SEED_USER_EMAIL, name: "Karim Buyer", role: "user" },
];

const listings = [
  ["iPhone 13 Pro 128GB", "Electronics", 62000, "like-new", "Dhaka", true],
  ["Samsung Galaxy S22 Ultra", "Electronics", 54000, "used", "Chattogram", false],
  ["MacBook Air M1 2020", "Electronics", 78000, "like-new", "Dhaka", true],
  ["Sony WH-1000XM4 Headphones", "Electronics", 21000, "used", "Sylhet", false],
  ["Canon EOS 200D II Camera", "Electronics", 36000, "used", "Dhaka", false],
  ["IKEA Wooden Dining Table", "Furniture", 12500, "used", "Dhaka", false],
  ["Ergonomic Office Chair", "Furniture", 8500, "like-new", "Narayanganj", false],
  ["Solid Wood Bookshelf", "Furniture", 6200, "used", "Khulna", false],
  ["Hero Honda Splendor Bike", "Vehicles", 48000, "used", "Dhaka", false],
  ["Yamaha FZ-S Motorcycle", "Vehicles", 135000, "like-new", "Gazipur", true],
  ["Clean Code (Robert Martin)", "Books", 650, "used", "Dhaka", false],
  ["The Alchemist - Paperback", "Books", 300, "used", "Rajshahi", false],
  ["Nike Air Max Sneakers", "Fashion", 4200, "like-new", "Dhaka", false],
  ["Leather Wallet & Belt Set", "Fashion", 1800, "used", "Chattogram", false],
  ["LG 8kg Washing Machine", "Home Appliances", 24000, "used", "Dhaka", false],
  ["Samsung 32-inch Smart TV", "Home Appliances", 28500, "like-new", "Dhaka", true],
] as const;

// Hosts pre-approved in the client's next.config.ts (no client change needed).
const photos = [
  "photo-1511707171634-5f897ff02aa9",
  "photo-1610945265064-0e34e5519bbf",
  "photo-1517336714731-489689fd1ca8",
  "photo-1505740420928-5e560c06d30e",
  "photo-1516035069371-29a1b244cc32",
  "photo-1499933374294-4584851497cc",
  "photo-1580480055273-228ff5388ef8",
  "photo-1594620302200-9a762244a156",
  "photo-1558981806-ec527fa84c39",
  "photo-1568772585407-9361f9bf3a87",
  "photo-1544947950-fa07a98d237f",
  "photo-1512820790803-83ca734da794",
  "photo-1542291026-7eec264c27ff",
  "photo-1627123424574-724758594e93",
  "photo-1626806787461-102c1bfaaea1",
  "photo-1593359677879-a4bb92f829d1",
];

async function main(): Promise<void> {
  await connectDB();
  const now = new Date();

  await Promise.all(
    categories.map((category) =>
      collections.categories().updateOne(
        { name: category.name },
        {
          $setOnInsert: {
            name: category.name,
            description: category.description,
            isActive: true,
            createdAt: now,
          },
        },
        { upsert: true },
      ),
    ),
  );

  await Promise.all(
    people.map((person) =>
      collections.users().updateOne(
        { email: person.email },
        {
          $setOnInsert: {
            name: person.name,
            email: person.email,
            role: person.role,
            sellerStatus: person.role === "seller" ? "approved" : undefined,
            businessName: person.businessName,
            isBanned: false,
            wishlist: [],
            createdAt: now,
            updatedAt: now,
          },
        },
        { upsert: true },
      ),
    ),
  );

  const categoryDocs = await collections.categories().find({}).toArray();
  const userDocs = await collections.users().find({ email: { $in: people.map((p) => p.email) } }).toArray();
  const categoryId = (name: string) => {
    const found = categoryDocs.find((doc) => doc.name === name);
    if (!found) throw new Error(`Missing dummy category: ${name}`);
    return found._id;
  };
  const seller = userDocs.find((doc) => doc.role === "seller");
  const buyer = userDocs.find((doc) => doc.role === "user");
  if (!seller || !buyer) throw new Error("Missing dummy users");

  await Promise.all(
    listings.map(([title, categoryName, price, condition, location, featured], index) =>
      collections.listings().updateOne(
        { title, sellerId: seller._id },
        {
          $set: {
            condition,
            images: [
              `https://images.unsplash.com/${photos[index]}?auto=format&fit=crop&w=600&q=80`,
            ],
          },
          $setOnInsert: {
            title,
            description: `Pre-owned ${title.toLowerCase()} in ${condition} condition. Located in ${location}.`,
            price,
            categoryId: categoryId(categoryName),
            location,
            sellerId: seller._id,
            status: "approved",
            isFeatured: featured,
            views: 0,
            isDeleted: false,
            createdAt: now,
            updatedAt: now,
          },
        },
        { upsert: true },
      ),
    ),
  );

  await collections.notifications().updateOne(
    { userId: buyer._id, type: "listing_approved" },
    {
      $setOnInsert: {
        userId: buyer._id,
        type: "listing_approved",
        title: "Welcome to Bechedaw",
        message: "Browse the marketplace to find your next pre-owned gem.",
        link: "/listings",
        isRead: false,
        createdAt: now,
      },
    },
    { upsert: true },
  );

  const [categoryCount, userCount, listingCount] = await Promise.all([
    collections.categories().countDocuments(),
    collections.users().countDocuments(),
    collections.listings().countDocuments(),
  ]);
  console.log(
    `[dummy] categories=${categoryCount} users=${userCount} listings=${listingCount}`,
  );
}

void main()
  .catch((error: unknown) => {
    console.error("[dummy] failed:", error);
    process.exitCode = 1;
  })
  .finally(() => void disconnectDB());
