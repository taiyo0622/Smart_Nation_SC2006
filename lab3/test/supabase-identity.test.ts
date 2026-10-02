import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { SupabaseIdentityGateway } from "../src/gateways/SupabaseIdentityGateway.js";
import { AppError } from "../src/domain/errors.js";

describe("Supabase identity gateway without the retired password boundary", () => {
  let server: Server, gateway: SupabaseIdentityGateway;
  let providerStatus = 200;
  const now = Math.floor(Date.now() / 1000);
  const token = (subject = "test-user", expiresAt = now + 3600) =>
    `header.${Buffer.from(JSON.stringify({ sub: subject, iat: now, exp: expiresAt })).toString("base64url")}.signature`;

  before(async () => {
    // Simulate provider validation, never contact real Supabase or create accounts.
    server = createServer((req, res) => {
      assert.equal(req.headers.apikey, "sb_publishable_test");
      assert.ok(req.headers.authorization?.startsWith("Bearer "));
      res.setHeader("Content-Type", "application/json");
      res.statusCode = providerStatus;
      if (providerStatus !== 200)
        res.end(JSON.stringify({ message: "PRIVATE_PROVIDER_DETAIL" }));
      else if (req.url === "/auth/v1/user")
        res.end(
          JSON.stringify({
            id: "test-user",
            email: "TEST@example.test",
            email_confirmed_at: "2026-01-01",
            app_metadata: { role: "SYSTEM_ADMIN" },
          }),
        );
      else if (req.url === "/auth/v1/logout?scope=global") res.end("{}");
      else {
        res.statusCode = 404;
        res.end("{}");
      }
    }).listen(0, "127.0.0.1");
    await once(server, "listening");
    gateway = new SupabaseIdentityGateway(
      `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      "sb_publishable_test",
      "",
    );
  });
  after(async () => {
    server.close();
    await once(server, "close");
  });

  it("returns provider-verified identity without metadata permissions", async () => {
    const identity = await gateway.authenticate(token());
    assert.equal(identity.subject, "test-user");
    assert.equal(identity.email, "test@example.test");
    assert.equal(identity.emailVerified, true);
    assert.ok(!("role" in identity));
  });

  it("rejects mismatched subjects and expired tokens after provider verification", async () => {
    for (const bearer of [token("another-user"), token("test-user", now - 1)])
      await assert.rejects(
        gateway.authenticate(bearer),
        (error: unknown) =>
          error instanceof AppError && error.code === "INVALID_TOKEN",
      );
  });

  it("does not expose upstream errors when the provider rejects a token", async () => {
    providerStatus = 401;
    try {
      await assert.rejects(
        gateway.authenticate(token()),
        (error: unknown) =>
          error instanceof AppError &&
          error.status === 401 &&
          !error.message.includes("PRIVATE_PROVIDER_DETAIL"),
      );
    } finally {
      providerStatus = 200;
    }
  });

  it("retains provider logout and requires server credentials for invitations", async () => {
    await gateway.terminateSession(token());
    await assert.rejects(
      gateway.invite("test@example.test"),
      (error: unknown) =>
        error instanceof AppError &&
        error.code === "INVITATIONS_NOT_CONFIGURED",
    );
  });
});
