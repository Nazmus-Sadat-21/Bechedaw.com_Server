import {
  MongoClient,
  type Collection,
  type CreateIndexesOptions,
  type Db,
  type Document,
  type IndexSpecification,
  type ObjectId,
} from "mongodb";
import { env } from "./env.js";

// ---------------------------------------------------------------------------
// Typed document shapes (USECASE.md §4.2)
// ---------------------------------------------------------------------------
export type Role = "admin" | "user" | "seller";
export type SellerStatus = "pending" | "approved" | "rejected";
export type ListingStatus = "pending" | "approved" | "rejected" | "sold";
export type OrderStatus =
  | "pending"
  | "confirmed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";
export type OrderPaymentStatus = "unpaid" | "paid" | "failed" | "refunded";
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";
export type ApplicationStatus = "pending" | "approved" | "rejected";

export interface UserDoc {
  _id: ObjectId;
  name: string;
  email: string;
  image?: string;
  phone?: string;
  address?: string;
  role: Role;
  sellerStatus?: SellerStatus;
  businessName?: string;
  businessDescription?: string;
  nidOrDocument?: string;
  isBanned?: boolean;
  wishlist: ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

export interface CategoryDoc {
  _id: ObjectId;
  name: string;
  description?: string;
  image?: string;
  isActive: boolean;
  createdAt: Date;
}

export interface ListingDoc {
  _id: ObjectId;
  title: string;
  description: string;
  images: string[];
  price: number;
  categoryId: ObjectId;
  condition: string;
  location: string;
  sellerId: ObjectId;
  status: ListingStatus;
  isFeatured: boolean;
  views: number;
  isDeleted?: boolean;
  soldOrderId?: ObjectId;
  rejectionNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrderDoc {
  _id: ObjectId;
  buyerId: ObjectId;
  sellerId: ObjectId;
  listingId: ObjectId;
  listingSnapshot: { title: string; image?: string; price: number };
  amount: number;
  status: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  shippingAddress: string;
  timeline: Array<{ status: OrderStatus; at: Date }>;
  refundRequest?: { reason?: string; at: Date };
  createdAt: Date;
  updatedAt: Date;
}

export interface PaymentDoc {
  _id: ObjectId;
  orderId: ObjectId;
  transactionId: string;
  amount: number;
  method: string;
  status: PaymentStatus;
  gatewayResponse?: Record<string, unknown>;
  createdAt: Date;
}

export interface ReviewDoc {
  _id: ObjectId;
  orderId: ObjectId;
  reviewerId: ObjectId;
  sellerId: ObjectId;
  listingId: ObjectId;
  rating: number;
  comment: string;
  createdAt: Date;
}

export interface NotificationDoc {
  _id: ObjectId;
  userId: ObjectId;
  type: string;
  title: string;
  message: string;
  link?: string;
  isRead: boolean;
  createdAt: Date;
}

export interface SellerApplicationDoc {
  _id: ObjectId;
  userId: ObjectId;
  businessName: string;
  businessDescription: string;
  nidOrDocument?: string;
  status: ApplicationStatus;
  reviewNote?: string;
  reviewedBy?: ObjectId;
  reviewedAt?: Date;
  createdAt: Date;
}

// ---------------------------------------------------------------------------
// Singleton client & typed collection getters
// ---------------------------------------------------------------------------
let client: MongoClient | undefined;
let db: Db | undefined;

export function getDb(): Db {
  if (!db) throw new Error("Database is not connected. Call connectDB() first.");
  return db;
}

export const collections = {
  users: (): Collection<UserDoc> => getDb().collection<UserDoc>("users"),
  categories: (): Collection<CategoryDoc> => getDb().collection<CategoryDoc>("categories"),
  listings: (): Collection<ListingDoc> => getDb().collection<ListingDoc>("listings"),
  orders: (): Collection<OrderDoc> => getDb().collection<OrderDoc>("orders"),
  payments: (): Collection<PaymentDoc> => getDb().collection<PaymentDoc>("payments"),
  reviews: (): Collection<ReviewDoc> => getDb().collection<ReviewDoc>("reviews"),
  notifications: (): Collection<NotificationDoc> =>
    getDb().collection<NotificationDoc>("notifications"),
  sellerApplications: (): Collection<SellerApplicationDoc> =>
    getDb().collection<SellerApplicationDoc>("sellerApplications"),
  sessions: (): Collection<{ _id: ObjectId; userId: ObjectId }> =>
    getDb().collection<{ _id: ObjectId; userId: ObjectId }>("session"),
};

async function ensureIndex<T extends Document>(
  collection: Collection<T>,
  keys: IndexSpecification,
  options: CreateIndexesOptions = {},
): Promise<void> {
  try {
    await collection.createIndex(keys, options);
  } catch (error) {
    const code = (error as { code?: number }).code;
    // Shared Better Auth DB may already have an equivalent index with a different name.
    if (code === 85 || code === 86) return;
    throw error;
  }
}

// Idempotent: createIndex is a no-op when identical; code 85/86 = existing key conflict.
export async function ensureIndexes(): Promise<void> {
  await Promise.all([
    ensureIndex(collections.users(), { email: 1 }, { unique: true }),
    ensureIndex(collections.users(), { role: 1, sellerStatus: 1 }),
    ensureIndex(collections.categories(), { name: 1 }, { unique: true }),
    ensureIndex(collections.listings(), { status: 1, createdAt: -1 }),
    ensureIndex(collections.listings(), { categoryId: 1 }),
    ensureIndex(collections.listings(), { sellerId: 1 }),
    ensureIndex(collections.listings(), { price: 1 }),
    ensureIndex(collections.listings(), { views: -1 }),
    ensureIndex(collections.orders(), { buyerId: 1 }),
    ensureIndex(collections.orders(), { sellerId: 1 }),
    ensureIndex(collections.orders(), { status: 1 }),
    ensureIndex(collections.orders(), { createdAt: -1 }),
    ensureIndex(collections.payments(), { transactionId: 1 }, { unique: true }),
    ensureIndex(collections.payments(), { orderId: 1 }, {
      unique: true,
      partialFilterExpression: { status: "paid" },
    }),
    ensureIndex(collections.reviews(), { orderId: 1 }, { unique: true }),
    ensureIndex(collections.reviews(), { sellerId: 1 }),
    ensureIndex(collections.notifications(), { userId: 1, isRead: 1, createdAt: -1 }),
    ensureIndex(collections.sellerApplications(), { userId: 1 }, {
      unique: true,
      partialFilterExpression: { status: "pending" },
    }),
  ]);
}

export async function connectDB(): Promise<void> {
  if (client) return;
  const mongo = new MongoClient(env.MONGODB_URI);
  await mongo.connect();
  client = mongo;
  db = mongo.db(env.MONGODB_DB);
  await ensureIndexes();
}

export async function disconnectDB(): Promise<void> {
  if (client) await client.close();
  client = undefined;
  db = undefined;
}
