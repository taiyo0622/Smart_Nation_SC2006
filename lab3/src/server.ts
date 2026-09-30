import { createServer } from "node:http";

import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { closeDatabasePool } from "./db/pool.js";

const server = createServer(createApp());

server.listen(env.port, env.host, () => {
  console.log(
    `TuitionFinder SG (${env.nodeEnv}) listening at http://${env.host}:${env.port}`,
  );
});

async function shutDown(signal: NodeJS.Signals): Promise<void> {
  console.log(`${signal} received; shutting down`);

  server.close(async (serverError) => {
    try {
      await closeDatabasePool();
    } catch (databaseError) {
      console.error("Failed to close the database pool", databaseError);
      process.exitCode = 1;
    }

    if (serverError !== undefined) {
      console.error("Failed to close the HTTP server", serverError);
      process.exitCode = 1;
    }
  });
}

process.once("SIGINT", () => void shutDown("SIGINT"));
process.once("SIGTERM", () => void shutDown("SIGTERM"));
