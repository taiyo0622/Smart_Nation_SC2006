import assert from "node:assert/strict";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";

describe("Express boilerplate", () => {
  let server: Server;
  let baseUrl = "";

  before(async () => {
    // Keep the unit tests deterministic even when a developer has configured
    // real Supabase credentials in the encrypted development environment.
    process.env.DATABASE_URL = "replace-with-test-database-url";
    const { createApp } = await import("../src/app.js");

    server = createApp().listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    server.close();
    await once(server, "close");
  });

  it("returns the hello-world response", async () => {
    const response = await fetch(`${baseUrl}/`);
    const body = (await response.json()) as Record<string, unknown>;

    assert.equal(response.status, 200);
    assert.equal(body.message, "Hello World");
    assert.equal(body.application, "TuitionFinder SG");
  });

  it("reports that the process is healthy", async () => {
    const response = await fetch(`${baseUrl}/health`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(body, { status: "ok" });
  });

  it("does not attempt a database connection before credentials are set", async () => {
    const response = await fetch(`${baseUrl}/health/db`);
    const body = (await response.json()) as Record<string, unknown>;

    assert.equal(response.status, 503);
    assert.equal(body.status, "not_configured");
  });
});
