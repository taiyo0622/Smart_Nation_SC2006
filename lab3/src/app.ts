import express from "express";
import helmet from "helmet";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { publicAuthConfig } from "./config/publicConfig.js";

import { env } from "./config/env.js";
import { healthRouter } from "./routes/health.js";
import { Application, type ApplicationDependencies } from "./Application.js";
import {
  cors,
  errorHandler,
  rateLimit,
  requestContext,
} from "./boundaries/middleware.js";

export function createApp(dependencies: ApplicationDependencies = {}) {
  const app = express();

  app.disable("x-powered-by");
  // Allow only the configured public Auth host and official map tiles in production.
  const authUrl = publicAuthConfig().supabaseUrl;
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "connect-src": [
            "'self'",
            ...(authUrl ? [new URL(authUrl).origin] : []),
          ],
          "img-src": ["'self'", "data:", "https://www.onemap.gov.sg"],
          "style-src": ["'self'", "'unsafe-inline'"],
          "upgrade-insecure-requests": env.nodeEnv === "production" ? [] : null,
        },
      },
    }),
  );
  app.use(requestContext);
  app.use(
    cors(
      (process.env.APP_ORIGINS ?? "http://localhost:5173,http://127.0.0.1:5173")
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  );
  app.use(express.json({ limit: "100kb" }));
  app.use("/api", rateLimit());

  app.get("/", (_request, response) => {
    response.json({
      message: "Hello World",
      application: "TuitionFinder SG",
      environment: env.nodeEnv,
    });
  });

  app.use("/health", healthRouter);
  new Application(dependencies).mount(app);

  // Keep the original hello-world endpoint; serve the built React application at /app.
  // This relative path works from both src/app.ts and compiled dist/app.js.
  const frontend = fileURLToPath(new URL("../frontend/dist/", import.meta.url));
  if (existsSync(`${frontend}index.html`)) {
    app.use((req, res, next) => {
      if (
        (req.method === "GET" || req.method === "HEAD") &&
        req.path === "/app"
      ) {
        const query = req.originalUrl.includes("?")
          ? req.originalUrl.slice(req.originalUrl.indexOf("?"))
          : "";
        res.redirect(308, `/app/${query}`);
        return;
      }
      next();
    });
    app.use("/app", express.static(frontend, { index: false }));
    app.get(["/app", "/app/{*path}"], (req, res, next) => {
      // Missing assets must remain 404s, not HTML masquerading as a JS/CSS response.
      if (req.path.startsWith("/app/assets/")) {
        next();
        return;
      }
      res.sendFile(`${frontend}index.html`);
    });
  }

  app.use((_request, response) => {
    response.status(404).json({ message: "Not found" });
  });
  app.use(errorHandler);

  return app;
}
