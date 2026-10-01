import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { OidcIdentityGateway } from "../src/gateways/OidcIdentityGateway.js";
import type { IdentityGateway } from "../src/gateways/ports.js";
import { AppError } from "../src/domain/errors.js";
import express from "express";
import { AccountAccessController } from "../src/boundaries/AccountAccessController.js";
import type { AccountControl } from "../src/controls/AccountControl.js";

describe("OIDC external boundary verifies signatures, client, issuer and PKCE", () => {
  let server: Server,
    base: string,
    gateway: OidcIdentityGateway,
    privateKey: Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];
  let nonce = "",
    challenge = "";
  const delegated: IdentityGateway = {
    authenticate: async () => {
      throw new Error("Unused");
    },
    invite: async () => ({ subject: "subject" }),
    terminateSession: async () => {},
  };
  async function token(
    clientId = "test-client",
    audience = "authenticated",
    expiration = "1h",
  ) {
    return new SignJWT({ client_id: clientId, email: "test@example.test" })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setSubject("test-subject")
      .setIssuedAt()
      .setExpirationTime(expiration)
      .setIssuer(`${base}/auth/v1`)
      .setAudience(audience)
      .sign(privateKey);
  }
  before(async () => {
    const keys = await generateKeyPair("RS256");
    privateKey = keys.privateKey;
    const jwk = {
      ...(await exportJWK(keys.publicKey)),
      kid: "test-key",
      alg: "RS256",
      use: "sig",
    };
    server = createServer(async (req, res) => {
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/discovery")
        res.end(
          JSON.stringify({
            issuer: `${base}/auth/v1`,
            authorization_endpoint: `${base}/authorize`,
            token_endpoint: `${base}/token`,
            jwks_uri: `${base}/jwks`,
            userinfo_endpoint: `${base}/userinfo`,
          }),
        );
      else if (req.url === "/jwks") res.end(JSON.stringify({ keys: [jwk] }));
      else if (req.url === "/userinfo")
        res.end(
          JSON.stringify({
            sub: "test-subject",
            email: "test@example.test",
            email_verified: true,
          }),
        );
      else if (req.url === "/token") {
        const chunks: Buffer[] = [];
        for await (const chunk of req)
          chunks.push(Buffer.from(chunk as Buffer));
        const params = new URLSearchParams(Buffer.concat(chunks).toString());
        if (
          createHash("sha256")
            .update(params.get("code_verifier") ?? "")
            .digest("base64url") !== challenge
        ) {
          res.statusCode = 400;
          res.end("{}");
          return;
        }
        const idToken = await new SignJWT({ nonce })
          .setProtectedHeader({ alg: "RS256", kid: "test-key" })
          .setSubject("test-subject")
          .setIssuedAt()
          .setExpirationTime("1h")
          .setIssuer(`${base}/auth/v1`)
          .setAudience("test-client")
          .sign(privateKey);
        res.end(
          JSON.stringify({
            access_token: await token(),
            id_token: idToken,
            expires_in: 3600,
          }),
        );
      } else {
        res.statusCode = 404;
        res.end("{}");
      }
    }).listen(0, "127.0.0.1");
    await once(server, "listening");
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    gateway = new OidcIdentityGateway(
      {
        discoveryUrl: `${base}/discovery`,
        clientId: "test-client",
        clientSecret: "",
        redirectUri: `${base}/callback`,
        authEndpoint: "",
        tokenEndpoint: "",
        jwksEndpoint: "",
        audience: "authenticated",
      },
      delegated,
    );
  });
  after(async () => {
    server.close();
    await once(server, "close");
  });
  it("accepts a verified provider identity without trusting provider role metadata", async () => {
    const identity = await gateway.authenticate(await token());
    assert.equal(identity.subject, "test-subject");
    assert.equal(identity.emailVerified, true);
    assert.equal("role" in identity, false);
  });
  it("rejects wrong client, wrong audience, expired and modified tokens", async () => {
    await assert.rejects(
      gateway.authenticate(await token("other-client")),
      (error: unknown) => error instanceof AppError && error.status === 401,
    );
    await assert.rejects(
      gateway.authenticate(await token("test-client", "other-audience")),
      (error: unknown) => error instanceof AppError && error.status === 401,
    );
    await assert.rejects(
      gateway.authenticate(await token("test-client", "authenticated", "-1s")),
      (error: unknown) => error instanceof AppError && error.status === 401,
    );
    const signed = await token();
    const parts = signed.split(".");
    parts[1] = Buffer.from(
      JSON.stringify({ sub: "forged", exp: 9999999999 }),
    ).toString("base64url");
    await assert.rejects(
      gateway.authenticate(parts.join(".")),
      (error: unknown) => error instanceof AppError && error.status === 401,
    );
  });
  it("completes PKCE exchange with a matching nonce and consumes state once", async () => {
    const login = await gateway.beginLogin();
    const url = new URL(login.url);
    challenge = url.searchParams.get("code_challenge")!;
    nonce = url.searchParams.get("nonce")!;
    assert.equal(url.searchParams.get("code_challenge_method"), "S256");
    assert.equal(url.searchParams.get("state"), login.state);
    const result = await gateway.completeLogin("test-code", login.state);
    assert.ok(result.accessToken);
    assert.equal(result.expiresIn, 3600);
    await assert.rejects(
      gateway.completeLogin("test-code", login.state),
      (error: unknown) =>
        error instanceof AppError && error.code === "INVALID_AUTH_STATE",
    );
  });

  it("returns browser logins to the test page without exposing tokens", async () => {
    const app = express();
    const controller = new AccountAccessController(
      {} as AccountControl,
      gateway,
    );
    app.use("/auth", controller.register());
    const browserServer = app.listen(0, "127.0.0.1");
    await once(browserServer, "listening");
    const browserBase = `http://127.0.0.1:${(browserServer.address() as AddressInfo).port}`;
    try {
      const start = await fetch(`${browserBase}/auth/begin?browser=1`, {
        redirect: "manual",
      });
      assert.equal(start.status, 302);
      const provider = new URL(start.headers.get("location")!);
      nonce = provider.searchParams.get("nonce")!;
      challenge = provider.searchParams.get("code_challenge")!;
      const cookies = start.headers
        .getSetCookie()
        .map((value) => value.split(";")[0])
        .join("; ");
      const callback = await fetch(
        `${browserBase}/auth/callback?code=test-code&state=${provider.searchParams.get("state")}`,
        {
          redirect: "manual",
          headers: { Cookie: cookies },
        },
      );
      assert.equal(callback.status, 303);
      assert.equal(callback.headers.get("location"), "/login");
      const sessionCookie = callback.headers
        .getSetCookie()
        .find((value) => value.startsWith("login_test_token="))!;
      assert.match(sessionCookie, /HttpOnly/);
      assert.match(sessionCookie, /SameSite=Lax/);
      assert.match(sessionCookie, /Path=\/login/);
      assert.doesNotMatch(await callback.text(), /accessToken/);
    } finally {
      browserServer.close();
      await once(browserServer, "close");
    }
  });
});
