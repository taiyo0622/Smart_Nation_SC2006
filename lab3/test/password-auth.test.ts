import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import express from "express";
import { SupabaseIdentityGateway } from "../src/gateways/SupabaseIdentityGateway.js";
import { LoginTestController } from "../src/boundaries/LoginTestController.js";
import type { AccountControl } from "../src/controls/AccountControl.js";
import { AppError } from "../src/domain/errors.js";
import { errorHandler } from "../src/boundaries/middleware.js";

describe("Password browser boundary with a mock Supabase provider", () => {
  let provider: Server,
    appServer: Server,
    base: string,
    gateway: SupabaseIdentityGateway;
  let latestPath = "",
    latestBody: Record<string, unknown> = {},
    providerStatus = 200,
    registered = false;
  const now = Math.floor(Date.now() / 1000);
  const token = `header.${Buffer.from(JSON.stringify({ sub: "test-user", iat: now, exp: now + 3600 })).toString("base64url")}.signature`;
  before(async () => {
    provider = createServer(async (req, res) => {
      latestPath = req.url!;
      assert.equal(req.headers.apikey, "sb_publishable_test");
      res.setHeader("Content-Type", "application/json");
      if (req.method === "POST") {
        const chunks: Buffer[] = [];
        for await (const chunk of req)
          chunks.push(Buffer.from(chunk as Buffer));
        latestBody = JSON.parse(Buffer.concat(chunks).toString());
      }
      res.statusCode = providerStatus;
      if (providerStatus !== 200) {
        res.end(JSON.stringify({ message: "PRIVATE_PROVIDER_DETAIL" }));
        return;
      }
      if (req.url?.startsWith("/auth/v1/token?")) {
        assert.equal(req.headers.authorization, undefined);
        res.end(
          JSON.stringify({
            access_token: token,
            refresh_token: "never-expose",
            expires_in: 3600,
          }),
        );
      } else if (req.url?.startsWith("/auth/v1/signup?")) {
        res.end(JSON.stringify({ id: "private-user-record" }));
      } else if (req.url === "/auth/v1/user") {
        assert.equal(req.headers.authorization, `Bearer ${token}`);
        res.end(
          JSON.stringify({
            id: "test-user",
            email: "test@example.test",
            email_confirmed_at: "2026-01-01",
          }),
        );
      } else res.end("{}");
    }).listen(0, "127.0.0.1");
    await once(provider, "listening");
    gateway = new SupabaseIdentityGateway(
      `http://127.0.0.1:${(provider.address() as AddressInfo).port}`,
      "sb_publishable_test",
      "",
      "http://localhost:3000/login",
    );
    const accounts = {
      authenticate: async () => {
        if (!registered)
          throw new AppError(401, "REGISTRATION_REQUIRED", "Register first");
        return { account: { display_name: "Alex", role: "PARENT" } };
      },
      register: async (_token: string, name: string, role: string) => {
        registered = true;
        return { display_name: name, role };
      },
      logout: async () => ({ providerSessionEnded: true }),
    } as unknown as AccountControl;
    const app = express();
    app.use(express.json());
    app.use(
      "/login",
      new LoginTestController(accounts, gateway, gateway).register(),
    );
    app.use(errorHandler);
    appServer = app.listen(0, "127.0.0.1");
    await once(appServer, "listening");
    base = `http://127.0.0.1:${(appServer.address() as AddressInfo).port}`;
  });
  after(async () => {
    appServer.close();
    provider.close();
    await Promise.all([once(appServer, "close"), once(provider, "close")]);
  });
  function post(path: string, body: unknown, cookie = "", origin = base) {
    return fetch(`${base}/login/${path}`, {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        Cookie: cookie,
      },
      body: JSON.stringify(body),
    });
  }
  it("rejects cross-origin and invalid credentials before forwarding to the provider", async () => {
    assert.equal(
      (
        await post(
          "password",
          { email: "test@example.test", password: "test-password" },
          "",
          "https://evil.example",
        )
      ).status,
      403,
    );
    assert.equal(
      (await post("password", { email: "not-email", password: "" })).status,
      400,
    );
  });
  it("signs in, protects the token in an HttpOnly cookie, and supports explicit local onboarding", async () => {
    const response = await post("password", {
      email: "test@example.test",
      password: "test-password",
    });
    assert.equal(response.status, 200);
    assert.deepEqual(latestBody, {
      email: "test@example.test",
      password: "test-password",
    });
    assert.equal(latestPath, "/auth/v1/token?grant_type=password");
    assert.deepEqual(await response.json(), { success: true });
    const setCookie = response.headers.get("set-cookie")!;
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Lax/);
    assert.match(setCookie, /Path=\/login/);
    const cookie = setCookie.split(";")[0]!;
    const session = await fetch(`${base}/login/session`, {
      headers: { Cookie: cookie },
    });
    assert.deepEqual(await session.json(), {
      signedIn: true,
      email: "test@example.test",
      registrationRequired: true,
    });
    const registration = await post(
      "register",
      { displayName: "Alex", role: "PARENT" },
      cookie,
    );
    assert.equal(registration.status, 201);
    const active = await fetch(`${base}/login/session`, {
      headers: { Cookie: cookie },
    });
    assert.equal((await active.json()).account.role, "PARENT");
    assert.equal(
      (await post("register", { displayName: "Admin", role: "ADMIN" }, cookie))
        .status,
      400,
    );
    const logout = await post("logout", {}, cookie);
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get("set-cookie")!, /login_test_token=;/);
  });
  it("signs up using the allowed confirmation redirect without returning user records", async () => {
    const response = await post("signup", {
      email: "test@example.test",
      password: "test-password",
    });
    assert.equal(response.status, 200);
    assert.equal(
      new URL(latestPath, "http://test").searchParams.get("redirect_to"),
      "http://localhost:3000/login",
    );
    assert.doesNotMatch(
      await response.text(),
      /private-user-record|never-expose/,
    );
    assert.equal(
      (await post("signup", { email: "test@example.test", password: "short" }))
        .status,
      400,
    );
  });
  it("sanitizes provider errors and handles provider rate limiting", async () => {
    try {
      providerStatus = 400;
      const response = await post("password", {
        email: "test@example.test",
        password: "incorrect",
      });
      assert.equal(response.status, 400);
      assert.doesNotMatch(await response.text(), /PRIVATE_PROVIDER_DETAIL/);
      providerStatus = 429;
      assert.equal(
        (
          await post("password", {
            email: "test@example.test",
            password: "incorrect",
          })
        ).status,
        429,
      );
    } finally {
      providerStatus = 200;
    }
  });
});
