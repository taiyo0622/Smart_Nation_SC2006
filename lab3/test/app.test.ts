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

  it("serves the browser login button and external script", async () => {
    const response = await fetch(`${baseUrl}/login`);
    assert.equal(response.status, 200);
    assert.match(
      await response.text(),
      /<button type="submit">Log in<\/button>/,
    );
    assert.match(
      response.headers.get("content-security-policy") ?? "",
      /script-src 'self'/,
    );
    const script = await fetch(`${baseUrl}/login/client.js`);
    assert.equal(script.status, 200);
    // The view is served as text; compile it separately to catch extraction/escaping mistakes.
    const browserCode = await script.text();
    assert.doesNotThrow(() => new Function(browserCode));
    const session = await fetch(`${baseUrl}/login/session`);
    assert.deepEqual(await session.json(), { signedIn: false });
  });

  it("allows same-origin browser requests and rejects cross-origin logout", async () => {
    const response = await fetch(`${baseUrl}/login/logout`, {
      method: "POST",
      headers: { Origin: baseUrl },
    });
    assert.equal(response.status, 200);
    assert.match(
      response.headers.get("set-cookie") ?? "",
      /login_test_token=;/,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/login/logout`, {
          method: "POST",
          headers: { Origin: "https://untrusted.example" },
        })
      ).status,
      403,
    );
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
