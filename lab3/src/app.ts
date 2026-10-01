import express from "express";
import helmet from "helmet";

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
  app.use(helmet());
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

  app.use((_request, response) => {
    response.status(404).json({ message: "Not found" });
  });
  app.use(errorHandler);

  return app;
}
