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
  let providerCode = "user_not_found";
  let deletes = 0;
  const now = Math.floor(Date.now() / 1000);
  const token = (subject = "test-user", expiresAt = now + 3600) =>
    `header.${Buffer.from(JSON.stringify({ sub: subject, iat: now, exp: expiresAt })).toString("base64url")}.signature`;

  before(async () => {
    // Simulate provider validation, never contact real Supabase or create accounts.
    server = createServer((req, res) => {
      assert.equal(
        req.headers.apikey,
        req.url?.startsWith("/auth/v1/invite") ||
          req.url?.startsWith("/auth/v1/admin/users/")
          ? "service_fixture"
          : "sb_publishable_test",
      );
      assert.ok(req.headers.authorization?.startsWith("Bearer "));
      res.setHeader("Content-Type", "application/json");
      res.statusCode = providerStatus;
      if (providerStatus !== 200)
        res.end(
          JSON.stringify({
            message: "PRIVATE_PROVIDER_DETAIL",
            code: providerCode,
          }),
        );
      else if (req.url?.startsWith("/auth/v1/invite?")) {
        assert.equal(
          new URL(req.url, "http://local").searchParams.get("redirect_to"),
          "http://127.0.0.1:5173/app/invitation",
        );
        res.end(JSON.stringify({ id: "invited-fixture" }));
      } else if (req.url === "/auth/v1/user")
        res.end(
          JSON.stringify({
            id: "test-user",
            email: "TEST@example.test",
            email_confirmed_at: "2026-01-01",
            app_metadata: { role: "SYSTEM_ADMIN" },
          }),
        );
      else if (
        req.url === "/auth/v1/admin/users/12345678-1234-4234-8234-123456789abc"
      ) {
        deletes++;
        assert.equal(req.method, "DELETE");
        assert.equal(req.headers.authorization, "Bearer service_fixture");
        let body = "";
        req.on("data", (chunk) => (body += chunk));
        req.on("end", () => {
          assert.deepEqual(JSON.parse(body), { should_soft_delete: false });
          res.end(
            JSON.stringify({ id: "12345678-1234-4234-8234-123456789abc" }),
          );
        });
      } else if (req.url === "/auth/v1/logout?scope=global") res.end("{}");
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

  it("uses an explicit invitation redirect with service-only credentials and rejects unsafe configuration", async () => {
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const configured = new SupabaseIdentityGateway(
      base,
      "sb_publishable_test",
      "service_fixture",
      "http://127.0.0.1:5173/app/invitation",
    );
    assert.equal(configured.invitationConfigured(), true);
    assert.equal(gateway.invitationConfigured(), false);
    assert.equal(
      (await configured.invite("fixture@example.test")).subject,
      "invited-fixture",
    );
    for (const redirect of [
      "",
      "http://external.example/app/invitation",
      "https://example.test/wrong",
      "https://example.test/app/invitation?redirect=evil",
    ])
      await assert.rejects(
        new SupabaseIdentityGateway(
          base,
          "sb_publishable_test",
          "service_fixture",
          redirect,
        ).invite("fixture@example.test"),
        (e: unknown) =>
          e instanceof AppError && e.code === "INVITATIONS_NOT_CONFIGURED",
      );
    providerStatus = 401;
    try {
      await assert.rejects(
        configured.invite("fixture@example.test"),
        (e: unknown) =>
          e instanceof AppError &&
          e.status === 503 &&
          e.code === "INVITATION_PROVIDER_FAILED" &&
          !e.message.includes("PRIVATE_PROVIDER_DETAIL"),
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
  it("deletes only the bound Supabase subject with server credentials and safe idempotent errors", async () => {
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const configured = new SupabaseIdentityGateway(
      base,
      "sb_publishable_test",
      "service_fixture",
    );
    const target = {
      issuer: `${base}/auth/v1`,
      subject: "12345678-1234-4234-8234-123456789abc",
      invitedSubject: null,
    };
    await configured.removeIdentity(target);
    await configured.removeIdentity({
      ...target,
      issuer: null,
      subject: null,
      invitedSubject: target.subject,
    });
    assert.equal(deletes, 2);
    assert.throws(
      () => gateway.assertIdentityRemoval(target),
      (e: unknown) =>
        e instanceof AppError && e.code === "AUTH_REMOVAL_NOT_CONFIGURED",
    );
    for (const invalid of [
      { ...target, issuer: "https://other-project.test/auth/v1" },
      { ...target, subject: "../someone" },
      { ...target, issuer: null },
      { ...target, issuer: null, subject: null },
    ])
      await assert.rejects(
        configured.removeIdentity(invalid),
        (e: unknown) =>
          e instanceof AppError &&
          ["AUTH_REMOVAL_UNSUPPORTED", "ACCOUNT_IDENTITY_MISSING"].includes(
            e.code,
          ),
      );
    assert.equal(deletes, 2);
    try {
      providerStatus = 404;
      await configured.removeIdentity(target);
      providerCode = "not_found";
      await assert.rejects(
        configured.removeIdentity(target),
        (e: unknown) =>
          e instanceof AppError && e.code === "AUTH_REMOVAL_FAILED",
      );
      providerStatus = 401;
      await assert.rejects(
        configured.removeIdentity(target),
        (e: unknown) =>
          e instanceof AppError &&
          e.status === 503 &&
          !e.message.includes("PRIVATE_PROVIDER_DETAIL"),
      );
    } finally {
      providerStatus = 200;
      providerCode = "user_not_found";
    }
  });
});
