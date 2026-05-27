import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import Fastify from "fastify";
import { env } from "./config/env.js";
import { authRoutes } from "./auth/routes.js";
import { companyRoutes } from "./modules/companies/routes.js";
import { documentRoutes } from "./modules/documents/routes.js";
import { memoRoutes } from "./modules/memos/routes.js";
import { runRoutes } from "./modules/run/routes.js";

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: env.NODE_ENV === "development" ? "info" : "warn"
    }
  });

  await app.register(cors, {
    origin: env.WEB_ORIGIN.split(",").map((origin) => origin.trim()),
    credentials: true
  });

  await app.register(cookie);
  await app.register(multipart, {
    limits: {
      fileSize: 30 * 1024 * 1024,
      files: 1
    }
  });

  app.get("/api/health", async () => ({
    ok: true,
    service: "ai-stock-analyst-api"
  }));

  await app.register(authRoutes);
  await app.register(companyRoutes);
  await app.register(documentRoutes);
  await app.register(runRoutes);
  await app.register(memoRoutes);

  return app;
}
