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

const isLocalUrl = (value: string) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(value);

// Stripe sends buyers back to SERVER_URL after payment, so a localhost value copied from .env to
// Vercel would send them to their own machine. Use the domain Vercel provides instead.
function resolveServerUrl(serverUrl: string): string {
  const vercelDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (!process.env.VERCEL || !isLocalUrl(serverUrl)) return serverUrl;
  if (!vercelDomain) {
    console.error("SERVER_URL points to localhost on Vercel. Set it to the deployed server URL.");
    return serverUrl;
  }
  return `https://${vercelDomain}`;
}

if (process.env.VERCEL && isLocalUrl(parsed.data.CLIENT_URL)) {
  console.error("CLIENT_URL points to localhost on Vercel. Set it to the deployed client URL.");
}

export const env = Object.freeze({ ...parsed.data, SERVER_URL: resolveServerUrl(parsed.data.SERVER_URL) });
export type Env = typeof env;
