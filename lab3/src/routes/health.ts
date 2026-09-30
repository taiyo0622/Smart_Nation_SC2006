import { Router } from "express";

import { hasDatabaseConfiguration } from "../config/env.js";
import { getDatabasePool } from "../db/pool.js";

export const healthRouter = Router();

healthRouter.get("/", (_request, response) => {
  response.json({ status: "ok" });
});

healthRouter.get("/db", async (_request, response) => {
  if (!hasDatabaseConfiguration()) {
    response.status(503).json({
      status: "not_configured",
      message: "Set DATABASE_URL before testing the database connection.",
    });
    return;
  }

  try {
    const result = await getDatabasePool().query<{
      database: string;
      database_user: string;
      server_time: Date;
    }>(
      "select current_database() as database, current_user as database_user, now() as server_time",
    );

    response.json({ status: "ok", database: result.rows[0] });
  } catch (error) {
    console.error("Database health check failed", error);
    response.status(503).json({
      status: "error",
      message: "Database connection failed. Check the server log for details.",
    });
  }
});
