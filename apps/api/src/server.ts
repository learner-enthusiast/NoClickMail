import * as Sentry from "@sentry/node";
import express from "express";
import { logger } from "@repo/logger";
import cors from "cors";
import cookieParser from "cookie-parser";

import * as trpcExpress from "@trpc/server/adapters/express";
import { generateOpenApiDocument, createOpenApiExpressMiddleware } from "trpc-to-openapi";
import { apiReference } from "@scalar/express-api-reference";

import { serverRouter, createContext } from "@repo/trpc/server";
import helmet from "helmet";
import { env } from "./env";
import { googleAuthRouter } from "./routes.ts/google-auth";
import { corsairAuthRouter } from "./routes.ts/corsair-auth";
import { webhookRouter } from "./routes.ts/webhooks";
import { eventsRouter } from "./routes.ts/events";
import { apiLimiter } from "./middleware/rate-limit";
import { serve } from "inngest/express";
import { inngest, inngestFunctions, isInngestEnabled } from "@repo/inngest";

export const app = express();
app.set("trust proxy", env.TRUST_PROXY_HOPS);
const openApiDocument = generateOpenApiDocument(serverRouter, {
  title: "Orion API",
  version: "1.0.0",
  baseUrl: env.BASE_URL.concat("/api"),
});

app.use(
  cors({
    origin(origin, callback) {
      // Non-browser clients (curl, server-to-server) may omit Origin
      if (!origin || env.CORS_ORIGINS.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`CORS blocked origin: ${origin}`));
    },
    credentials: true,
  }),
);

app.use(
  helmet({
    contentSecurityPolicy: false,

    crossOriginEmbedderPolicy: false,

    referrerPolicy: {
      policy: "strict-origin-when-cross-origin",
    },

    hsts:
      env.NODE_ENV === "production" || env.NODE_ENV === "prod"
        ? {
            maxAge: 31536000,
            includeSubDomains: true,
            preload: true,
          }
        : false,
  }),
);
// Headroom for a multi-file chat message: base64 inflates the 20MB attachment
// budget to ~27MB before JSON overhead.
app.use(express.json({ limit: "30mb" }));
app.use(cookieParser());
app.use((req, res, next) => {
  const start = Date.now();

  res.on("finish", () => {
    logger.info(`${req.method} ${req.originalUrl} -> ${res.statusCode}`, {
      durationMs: Date.now() - start,
    });
  });

  next();
});
app.get("/", (req, res) => {
  return res.json({ message: "Orion API is up and running" });
});

app.get("/health", (req, res) => {
  return res.json({ message: "Orion API is healthy", healthy: true });
});

if (process.env.SENTRY_DSN?.trim()) {
  app.get("/sentry-test-error", () => {
    throw new Error(`Sentry test error ${Date.now()}`);
  });
}

if (env.PUBLIC_OPENAPI_DOCS === "true") {
  logger.debug(`openapi.json: ${env.BASE_URL}/openapi.json`);
  app.get("/openapi.json", (req, res) => {
    return res.json(openApiDocument);
  });

  logger.debug(`docs: ${env.BASE_URL}/docs`);
  app.use("/docs", apiReference({ url: "/openapi.json" }));
}
app.use("/auth", googleAuthRouter);
app.use("/connect", corsairAuthRouter);
app.use("/webhooks", webhookRouter);
app.use("/events", eventsRouter);

if (isInngestEnabled()) {
  app.use(
    "/api/inngest",
    serve({
      client: inngest,
      functions: inngestFunctions,
    }),
  );
  logger.info("Inngest serve mounted at /api/inngest");
}

app.use(
  "/api",
  apiLimiter,
  createOpenApiExpressMiddleware({
    router: serverRouter,
    createContext,
  }),
);

app.use(
  "/trpc",
  apiLimiter,
  trpcExpress.createExpressMiddleware({
    router: serverRouter,
    createContext,
    onError({ error, path, type, ctx, req }) {
      logger.error("tRPC error", {
        path,
        type,
        code: error.code,
        message: error.message,
        userId: "user" in (ctx as object) ? (ctx as { user?: string }).user : undefined,
        method: req.method,
        url: req.url,
      });
    },
  }),
);

if (process.env.SENTRY_DSN?.trim()) {
  Sentry.setupExpressErrorHandler(app);
}

export default app;
