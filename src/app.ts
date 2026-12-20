import cors from "cors";
import express, { type Application } from "express";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";
import { asyncHandler } from "./middlewares/errorHandler.js";
import { authRoutes } from "./modules/user/auth.route.js";
import { adminUserRoutes, userRoutes } from "./modules/user/user.route.js";
import { categoryRoutes } from "./modules/category/category.route.js";
import { contactRoutes } from "./modules/contact/contact.route.js";
import { adminListingRoutes, listingRoutes, sellerListingRoutes } from "./modules/listing/listing.route.js";
import { notificationRoutes } from "./modules/notification/notification.route.js";
import { adminOrderRoutes, orderRoutes, sellerSalesRoutes } from "./modules/order/order.route.js";
import { adminPaymentRoutes, adminRefundRoute, paymentRoutes, sellerPaymentRoutes, webhookHandler } from "./modules/payment/payment.route.js";
import { adminReviewRoutes, reviewRoutes } from "./modules/review/review.route.js";
import { aiRoutes } from "./modules/ai/ai.route.js";
import {
  adminApplicationRoutes,
  adminSellerRoutes,
  sellerApplicationRoutes,
} from "./modules/sellerApplication/sellerApplication.route.js";
import { adminStatsRoutes, sellerStatsRoutes, statsRoutes } from "./modules/stats/stats.route.js";
import { wishlistRoutes } from "./modules/wishlist/wishlist.route.js";
import { sendSuccess } from "./utils/sendResponse.js";

export function createApp(): Application {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_URL, credentials: true }));
  if (env.NODE_ENV === "development") app.use(morgan("dev"));

  app.post("/api/payments/webhook", express.raw({ type: "application/json" }), asyncHandler(webhookHandler));

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true }));

  app.get("/api/health", (_req, res) => sendSuccess(res, { status: "ok" }));

  app.use("/api/auth", authRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/admin/users", adminUserRoutes);
  app.use("/api/categories", categoryRoutes);
  app.use("/api/contact", contactRoutes);
  app.use("/api/listings", listingRoutes);
  app.use("/api/seller/listings", sellerListingRoutes);
  app.use("/api/admin/listings", adminListingRoutes);
  app.use("/api/wishlist", wishlistRoutes);
  app.use("/api/orders", orderRoutes);
  app.use("/api/seller/sales", sellerSalesRoutes);
  app.use("/api/admin/orders", adminOrderRoutes);
  app.use("/api/payments", paymentRoutes);
  app.use("/api/seller/payments", sellerPaymentRoutes);
  app.use("/api/admin/transactions", adminPaymentRoutes);
  app.use("/api/admin/orders", adminRefundRoute);
  app.use("/api/reviews", reviewRoutes);
  app.use("/api/admin/reviews", adminReviewRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/seller-applications", sellerApplicationRoutes);
  app.use("/api/admin/seller-applications", adminApplicationRoutes);
  app.use("/api/admin/sellers", adminSellerRoutes);
  app.use("/api/stats", statsRoutes);
  app.use("/api/seller/stats", sellerStatsRoutes);
  app.use("/api/admin/stats", adminStatsRoutes);
  app.use("/api/ai", aiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

export const app = createApp();
