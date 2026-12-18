import { app } from "./app.js";
import { connectDB, disconnectDB } from "./config/db.js";
import { env } from "./config/env.js";

async function bootstrap(): Promise<void> {
  await connectDB();
  console.log("[bechedaw] MongoDB connected, indexes verified");

  const server = app.listen(env.PORT, () => {
    console.log(`[bechedaw] API listening on http://localhost:${env.PORT}`);
  });

  const shutdown = (signal: string): void => {
    console.log(`[bechedaw] ${signal} received, shutting down`);
    server.close(() => {
      void disconnectDB().finally(() => process.exit(0));
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

void bootstrap().catch((error: unknown) => {
  console.error("[bechedaw] Failed to start server:", error);
  process.exit(1);
});
