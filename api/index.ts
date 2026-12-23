import { app } from "../src/app.js";
import { connectDB } from "../src/config/db.js";

export const config = {
  api: {
    // Required so Stripe webhook signature verification can read the raw body.
    bodyParser: false,
  },
};

let ready: Promise<void> | null = null;

function ensureReady() {
  if (!ready) {
    ready = connectDB().catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}

export default async function handler(req: unknown, res: unknown) {
  await ensureReady();
  return (app as unknown as (req: unknown, res: unknown) => unknown)(req, res);
}
