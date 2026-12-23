import "dotenv/config";
import { z } from "zod";

// Fails fast on boot: SEC-10 keeps every secret in server env only.
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  // Trailing slashes break CORS origin matching and JWKS issuer/audience checks.
  CLIENT_URL: z.string().trim().min(1).transform((value) => value.replace(/\/+$/, "")),
  SERVER_URL: z.string().trim().min(1).transform((value) => value.replace(/\/+$/, "")),
  MONGODB_URI: z.string().min(1),
  MONGODB_DB: z.string().min(1).default("bechedaw"),
  STRIPE_SECRET_KEY: z.string().optional().default(""),
  STRIPE_WEBHOOK_SECRET: z.string().optional().default(""),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
  SEED_ADMIN_EMAIL: z.string().min(1).default("admin@bechedaw.com"),
  SEED_ADMIN_PASSWORD: z.string().min(1).default("Admin123!"),
  SEED_SELLER_EMAIL: z.string().min(1).default("seller@bechedaw.com"),
  SEED_SELLER_PASSWORD: z.string().min(1).default("Seller123!"),
  SEED_USER_EMAIL: z.string().min(1).default("user@bechedaw.com"),
  SEED_USER_PASSWORD: z.string().min(1).default("User123!"),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("\n");
  console.error(`Invalid environment variables:\n${details}`);
  process.exit(1);
}

export const env = Object.freeze(parsed.data);
export type Env = typeof env;
