import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { OneMapTokenProvider } from "../src/gateways/OneMapTokenProvider.js";
import { OneMapGateway } from "../src/gateways/OneMapGateway.js";
import { AppError } from "../src/domain/errors.js";

const credentials = {
  email: "test@example.invalid",
  password: "private-password",
};
const epoch = 1800000000000;
const authPath = "https://www.onemap.gov.sg/api/auth/post/getToken";
const authResponse = (token: string, now = epoch) =>
  Response.json({
    access_token: token,
    expiry_timestamp: String(now / 1000 + 259200),
  });
const safeCode = (code: string) => (error: unknown) =>
  error instanceof AppError &&
  error.code === code &&
  !JSON.stringify(error).includes("private-password") &&
  !error.message.includes("secret");

describe("OneMap automatic token renewal", () => {
  it("shares login across requests, caches tokens and renews before expiry", async () => {
    let now = epoch,
      calls = 0;
    const provider = new OneMapTokenProvider(
      "expired-static",
      credentials,
      async (input, init) => {
        calls++;
        assert.equal(String(input), authPath);
        assert.equal(init?.method, "POST");
        assert.equal(init?.redirect, "error");
        assert.ok(init?.signal);
        assert.equal(
          new Headers(init?.headers).get("Content-Type"),
          "application/json",
        );
        assert.deepEqual(JSON.parse(String(init?.body)), credentials);
        assert.ok(!String(input).includes(credentials.password));
        return authResponse(`token-${calls}`, now);
      },
      () => now,
    );
    assert.deepEqual(
      await Promise.all([
        provider.getToken(),
        provider.getToken(),
        provider.getToken(),
      ]),
      ["token-1", "token-1", "token-1"],
    );
    assert.equal(calls, 1);
    now += 259200000 - 300001;
    assert.equal(await provider.getToken(), "token-1");
    now += 2;
    assert.equal(await provider.getToken(), "token-2");
    assert.equal(calls, 2);
  });

  it("shares forced renewal and ignores delayed rejection of an old token", async () => {
    let calls = 0;
    const provider = new OneMapTokenProvider(
      "",
      credentials,
      async () => authResponse(`token-${++calls}`),
      () => epoch,
    );
    assert.equal(await provider.getToken(), "token-1");
    assert.deepEqual(
      await Promise.all([
        provider.getToken("token-1"),
        provider.getToken("token-1"),
      ]),
      ["token-2", "token-2"],
    );
    assert.equal(await provider.getToken("token-1"), "token-2");
    assert.equal(calls, 2);
  });

  for (const rejection of [401, 403, 200]) {
    it(`renews once after a ${rejection} token rejection and uses the renewed bearer header`, async () => {
      let logins = 0,
        reads = 0;
      const gateway = new OneMapGateway(
        "expired-static",
        async (input, init) => {
          if (String(input) === authPath)
            return authResponse(`token-${++logins}`);
          assert.equal(
            new URL(String(input)).origin,
            "https://www.onemap.gov.sg",
          );
          reads++;
          assert.equal(
            new Headers(init?.headers).get("Authorization"),
            `Bearer token-${reads}`,
          );
          if (reads === 1)
            return rejection === 200
              ? Response.json({
                  error: "Authentication token expired. Please renew",
                  results: [],
                })
              : new Response("secret diagnostics", { status: rejection });
          return Response.json({ results: [] });
        },
        credentials,
        () => epoch,
      );
      assert.deepEqual(await gateway.search("310008"), []);
      assert.equal(logins, 2);
      assert.equal(reads, 2);
      await gateway.search("310008");
      assert.equal(reads, 2);
    });
  }

  it("stops after one retry and never renews for ordinary upstream outages", async () => {
    for (const status of [401, 503]) {
      let logins = 0,
        reads = 0;
      const gateway = new OneMapGateway(
        "",
        async (input) => {
          if (String(input) === authPath)
            return authResponse(`token-${++logins}`);
          reads++;
          return new Response("secret upstream diagnostics", { status });
        },
        credentials,
        () => epoch,
      );
      await assert.rejects(
        gateway.search("310008"),
        safeCode(
          status === 401 ? "ONEMAP_TOKEN_REJECTED" : "ONEMAP_UNAVAILABLE",
        ),
      );
      assert.equal(reads, status === 401 ? 2 : 1);
      assert.equal(logins, status === 401 ? 2 : 1);
    }
  });

  it("sanitizes failures, applies a short cooldown and recovers after it", async () => {
    let now = epoch,
      calls = 0;
    const provider = new OneMapTokenProvider(
      "",
      credentials,
      async () =>
        ++calls === 1
          ? new Response("private-password secret diagnostics", { status: 401 })
          : authResponse("recovered", now),
      () => now,
    );
    await assert.rejects(provider.getToken(), safeCode("ONEMAP_AUTH_REJECTED"));
    await assert.rejects(provider.getToken(), safeCode("ONEMAP_AUTH_REJECTED"));
    assert.equal(calls, 1);
    now += 10001;
    assert.equal(await provider.getToken(), "recovered");
    assert.equal(calls, 2);
  });

  it("rejects partial configuration, malformed login responses and unusable expiry", async () => {
    const partial = new OneMapTokenProvider(
      "legacy",
      { email: credentials.email },
      async () => {
        assert.fail("partial credentials must not be submitted");
      },
    );
    await assert.rejects(partial.getToken(), safeCode("ONEMAP_NOT_CONFIGURED"));
    for (const payload of [
      { error: "private-password" },
      { access_token: "secret", expiry_timestamp: epoch / 1000 },
      { access_token: "bad\nheader", expiry_timestamp: epoch / 1000 + 259200 },
    ]) {
      const provider = new OneMapTokenProvider(
        "",
        credentials,
        async () => Response.json(payload),
        () => epoch,
      );
      await assert.rejects(
        provider.getToken(),
        safeCode("ONEMAP_AUTH_INVALID_RESPONSE"),
      );
    }
    const offline = new OneMapTokenProvider("", credentials, async () => {
      throw new Error("secret private-password");
    });
    await assert.rejects(
      offline.getToken(),
      safeCode("ONEMAP_AUTH_UNAVAILABLE"),
    );
  });

  it("keeps manual-token fallback without submitting account credentials", async () => {
    const provider = new OneMapTokenProvider("Bearer legacy", {}, async () =>
      assert.fail("no login"),
    );
    assert.equal(await provider.getToken(), "legacy");
    await assert.rejects(
      provider.getToken("legacy"),
      safeCode("ONEMAP_TOKEN_REJECTED"),
    );
  });
});
