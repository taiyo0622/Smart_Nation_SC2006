import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { pipelineEnvironment } from "./environment.mjs";

describe("Compiled production server and frontend", { timeout: 30_000 }, () => {
  let child;
  let base;
  before(async () => {
    const reservation = createServer();
    reservation.listen(0, "127.0.0.1");
    await once(reservation, "listening");
    const { port } = reservation.address();
    await new Promise((resolve, reject) =>
      reservation.close((error) => (error ? reject(error) : resolve())),
    );
    base = `http://127.0.0.1:${port}`;
    child = spawn(process.execPath, ["dist/server.js"], {
      cwd: fileURLToPath(new URL("../", import.meta.url)),
      env: {
        ...pipelineEnvironment(),
        NODE_ENV: "production",
        DATABASE_URL: "",
        HOST: "127.0.0.1",
        PORT: String(port),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Production server did not start")),
        15_000,
      );
      const fail = () => {
        clearTimeout(timer);
        reject(new Error("Production server exited before startup"));
      };
      child.once("error", fail);
      child.once("exit", fail);
      child.stderr.resume();
      child.stdout.on("data", (data) => {
        if (data.toString().includes("listening at")) {
          clearTimeout(timer);
          child.off("exit", fail);
          resolve();
        }
      });
    });
  });
  after(async () => {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, "exit");
    child.kill("SIGTERM");
    const timer = setTimeout(() => child.kill("SIGKILL"), 5000);
    try {
      await exited;
    } finally {
      clearTimeout(timer);
    }
  });
  const get = (path, options) =>
    fetch(`${base}${path}`, { signal: AbortSignal.timeout(5000), ...options });

  it("starts the compiled entry point in production mode and reports health", async () => {
    const root = await get("/");
    assert.equal(root.status, 200);
    assert.equal((await root.json()).environment, "production");
    const health = await get("/health");
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: "ok" });
    const database = await get("/health/db");
    assert.equal(database.status, 503);
    assert.equal((await database.json()).status, "not_configured");
  });

  it("serves the SPA and all entry assets with correct content types", async () => {
    const response = await get("/app/");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/html/);
    const html = await response.text();
    assert.match(html, /id="root"/);
    const assets = [
      ...html.matchAll(/(?:src|href)="(\/app\/assets\/[^"?#]+\.(?:js|css))"/g),
    ].map((match) => match[1]);
    assert.ok(
      assets.some((asset) => asset.endsWith(".js")),
      "Built JavaScript entry is missing",
    );
    assert.ok(
      assets.some((asset) => asset.endsWith(".css")),
      "Built stylesheet is missing",
    );
    for (const asset of assets) {
      const entry = await get(asset);
      assert.equal(entry.status, 200, asset);
      assert.match(
        entry.headers.get("content-type"),
        asset.endsWith(".js") ? /javascript/ : /text\/css/,
      );
      assert.ok((await entry.text()).length > 0, asset);
    }
    const deepLink = await get("/app/workspace");
    assert.equal(deepLink.status, 200);
    assert.equal(await deepLink.text(), html);
    const redirect = await get("/app?source=pipeline", { redirect: "manual" });
    assert.equal(redirect.status, 308);
    assert.equal(redirect.headers.get("location"), "/app/?source=pipeline");
    assert.equal((await get("/app/assets/missing-pipeline.js")).status, 404);
  });

  it("keeps private routes and test harness endpoints unavailable to guests", async () => {
    assert.equal((await get("/api/auth/me")).status, 401);
    assert.equal((await get("/__e2e/ready")).status, 404);
    assert.equal((await get("/__e2e/reset", { method: "POST" })).status, 404);
    const config = await get("/api/config");
    assert.equal(config.status, 200);
    assert.deepEqual(await config.json(), {
      supabaseUrl: "",
      supabasePublishableKey: "",
    });
  });
});
