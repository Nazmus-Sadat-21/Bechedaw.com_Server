/**
 * Idempotent seed: categories, demo users, 24+ listings, sample delivered orders+reviews.
 * Safe to run repeatedly (upserts / stable keys, no duplicates).
 */
import { ObjectId } from "mongodb";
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

const people: Array<{ email: string; name: string; role: Role; businessName?: string; sellerStatus?: "approved" }> = [
  { email: env.SEED_ADMIN_EMAIL, name: "Bechedaw Admin", role: "admin" },
  { email: env.SEED_SELLER_EMAIL, name: "Rahim Seller", role: "seller", sellerStatus: "approved", businessName: "Rahim's Pre-Loved Store" },
  { email: env.SEED_USER_EMAIL, name: "Karim Buyer", role: "user" },
];

const listings = [
  ["iPhone 13 Pro 128GB", "Electronics", 62000, "like-new", "Dhaka", true],
  ["Samsung Galaxy S22 Ultra", "Electronics", 54000, "used", "Chattogram", false],
  ["MacBook Air M1 2020", "Electronics", 78000, "like-new", "Dhaka", true],
  ["Sony WH-1000XM4 Headphones", "Electronics", 21000, "used", "Sylhet", false],
  ["Canon EOS 200D II Camera", "Electronics", 36000, "used", "Dhaka", false],
  ["Dell Inspiron 15 Laptop", "Electronics", 42000, "used", "Rajshahi", false],
  ["Xiaomi Redmi Note 12", "Electronics", 16500, "like-new", "Khulna", false],
  ["IKEA Wooden Dining Table", "Furniture", 12500, "used", "Dhaka", false],
  ["Ergonomic Office Chair", "Furniture", 8500, "like-new", "Narayanganj", false],
  ["Solid Wood Bookshelf", "Furniture", 6200, "used", "Khulna", false],
  ["L-Shaped Sofa Set", "Furniture", 35000, "used", "Dhaka", true],
  ["Bedside Table Pair", "Furniture", 4500, "like-new", "Gazipur", false],
  ["Hero Honda Splendor Bike", "Vehicles", 48000, "used", "Dhaka", false],
  ["Yamaha FZ-S Motorcycle", "Vehicles", 135000, "like-new", "Gazipur", true],
  ["Bicycle Hybrid 21 Speed", "Vehicles", 9500, "used", "Chattogram", false],
  ["TVS Apache RTR 160", "Vehicles", 98000, "used", "Sylhet", false],
  ["Clean Code (Robert Martin)", "Books", 650, "used", "Dhaka", false],
  ["The Alchemist - Paperback", "Books", 300, "used", "Rajshahi", false],
  ["Atomic Habits Hardcover", "Books", 550, "like-new", "Dhaka", false],
  ["IELTS Academic Guide Set", "Books", 900, "used", "Chattogram", false],
  ["Nike Air Max Sneakers", "Fashion", 4200, "like-new", "Dhaka", false],
  ["Leather Wallet & Belt Set", "Fashion", 1800, "used", "Chattogram", false],
  ["LG 8kg Washing Machine", "Home Appliances", 24000, "used", "Dhaka", false],
  ["Samsung 32-inch Smart TV", "Home Appliances", 28500, "like-new", "Dhaka", true],
] as const;

const photos = [
  "photo-1511707171634-5f897ff02aa9","photo-1610945265064-0e34e5519bbf","photo-1517336714731-489689fd1ca8","photo-1505740420928-5e560c06d30e",
  "photo-1516035069371-29a1b244cc32","photo-1496181133206-80ce9b88a853","photo-1510557880182-3d4d3cba35a5","photo-1499933374294-4584851497cc",
  "photo-1580480055273-228ff5388ef8","photo-1594620302200-9a762244a156","photo-1555041469-a586c61ea9bc","photo-1499933374294-4584851497cc",
  "photo-1558981806-ec527fa84c39","photo-1568772585407-9361f9bf3a87","photo-1485965120184-e220f721d03e","photo-1558981403-c5f9899a28bc",
  "photo-1544947950-fa07a98d237f","photo-1512820790803-83ca734da794","photo-1589829085413-56de8ae18c73","photo-1524995997946-a1c2e315a42f",
  "photo-1542291026-7eec264c27ff","photo-1627123424574-724758594e93","photo-1626806787461-102c1bfaaea1","photo-1593359677879-a4bb92f829d1",
];

async function main() {
  await connectDB();
  const now = new Date();

  for (const c of categories) {
    await collections.categories().updateOne(
      { name: c.name },
      { $set: { description: c.description, isActive: true }, $setOnInsert: { name: c.name, createdAt: now } },
      { upsert: true },
    );
  }

  for (const p of people) {
    await collections.users().updateOne(
      { email: p.email },
      {
        $set: { name: p.name, role: p.role, isBanned: false, ...(p.sellerStatus ? { sellerStatus: p.sellerStatus } : {}), ...(p.businessName ? { businessName: p.businessName } : {}), updatedAt: now },
        $setOnInsert: { email: p.email, wishlist: [], createdAt: now },
      },
      { upsert: true },
    );
  }

  const categoryDocs = await collections.categories().find({}).toArray();
  const seller = await collections.users().findOne({ email: env.SEED_SELLER_EMAIL });
  const buyer = await collections.users().findOne({ email: env.SEED_USER_EMAIL });
  if (!seller || !buyer) throw new Error("Missing seeded users (create accounts in Better Auth first, then re-run seed)");

  const catId = (name: string) => {
    const c = categoryDocs.find((d) => d.name === name);
    if (!c) throw new Error(`Missing category ${name}`);
    return c._id;
  };

  for (let i = 0; i < listings.length; i++) {
    const [title, categoryName, price, condition, location, featured] = listings[i];
    await collections.listings().updateOne(
      { title, sellerId: seller._id },
      {
        $set: { condition, location, isFeatured: featured, isDeleted: false, status: "approved", categoryId: catId(categoryName), price, updatedAt: now,
          images: [`https://images.unsplash.com/${photos[i]}?auto=format&fit=crop&w=800&q=80`],
          description: `Pre-owned ${title.toLowerCase()} in ${condition} condition. Located in ${location}. Pickup/meetup available.` },
        $setOnInsert: { title, sellerId: seller._id, views: Math.floor(i * 7 + 3), createdAt: new Date(now.getTime() - i * 86400000) },
      },
      { upsert: true },
    );
  }

  // Sample delivered orders + reviews for analytics/testimonials (idempotent by deterministic key).
  const sampleListings = await collections.listings().find({ sellerId: seller._id, status: "approved" }).sort({ createdAt: -1 }).limit(3).toArray();
  for (let i = 0; i < sampleListings.length; i++) {
    const l = sampleListings[i];
    const orderId = new ObjectId(`00000000000000000000000${i + 1}`);
    const existingOrder = await collections.orders().findOne({ _id: orderId });
    const base = {
      buyerId: buyer._id, sellerId: seller._id, listingId: l._id,
      listingSnapshot: { title: l.title, image: l.images?.[0], price: l.price }, amount: l.price,
      status: "delivered" as const, paymentStatus: "paid" as const, shippingAddress: { fullName: "Karim Buyer", phone: "01700000000", address: "Demo address", city: "Dhaka" },
      timeline: [
        { status: "pending" as const, at: new Date(now.getTime() - 86400000 * 3) },
        { status: "confirmed" as const, at: new Date(now.getTime() - 86400000 * 2) },
        { status: "shipped" as const, at: new Date(now.getTime() - 86400000) },
        { status: "delivered" as const, at: now },
      ],
      updatedAt: now,
    };
    if (!existingOrder) {
      await collections.orders().insertOne({ _id: orderId, ...base, createdAt: new Date(now.getTime() - 86400000 * 3) });
    } else {
      await collections.orders().updateOne({ _id: orderId }, { $set: base });
    }

    const txId = `seed_txn_${i + 1}`;
    await collections.payments().updateOne(
      { transactionId: txId },
      { $set: { orderId, amount: l.price, method: "stripe", status: "paid", gatewayResponse: { seed: true } }, $setOnInsert: { _id: new ObjectId(), transactionId: txId, createdAt: now } },
      { upsert: true },
    );

    await collections.reviews().updateOne(
      { orderId },
      { $setOnInsert: { _id: new ObjectId(), orderId, reviewerId: buyer._id, sellerId: seller._id, listingId: l._id, rating: 5 - (i % 2), comment: "Great product and smooth transaction. Recommended seller.", createdAt: now } },
      { upsert: true },
    );
  }

  const [catCount, listingCount, orderCount, reviewCount] = await Promise.all([
    collections.categories().countDocuments(),
    collections.listings().countDocuments({ isDeleted: { $ne: true } }),
    collections.orders().countDocuments(),
    collections.reviews().countDocuments(),
  ]);
  console.log(`[seed] categories=${catCount} listings=${listingCount} orders=${orderCount} reviews=${reviewCount}`);
}

void main()
  .catch((e) => { console.error("[seed] failed:", e); process.exitCode = 1; })
  .finally(() => void disconnectDB());
