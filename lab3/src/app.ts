import express from "express";
import helmet from "helmet";

import { env } from "./config/env.js";
import { healthRouter } from "./routes/health.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(express.json({ limit: "100kb" }));

  app.get("/", (_request, response) => {
    response.json({
      message: "Hello World",
      application: "TuitionFinder SG",
      environment: env.nodeEnv,
    });
  });

  app.use("/health", healthRouter);

  app.use((_request, response) => {
    response.status(404).json({ message: "Not found" });
  });

  return app;
}
