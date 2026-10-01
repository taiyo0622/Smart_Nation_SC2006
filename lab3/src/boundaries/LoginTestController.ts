import { loginHtml, loginStyles, loginScript } from "../views/LoginPage.js";
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type {
  IdentityGateway,
  PasswordIdentityGateway,
} from "../gateways/ports.js";
import { AppError, requireCondition } from "../domain/errors.js";
import { accountRegistration } from "../domain/validation.js";
import { rateLimit } from "./middleware.js";

const credentials = z.strictObject({
  email: z.email().max(254),
  password: z.string().min(1).max(256),
});

/** Browser boundary: password sign-in/signup → Supabase; onboarding → AccountControl. */
export class LoginTestController {
  /**
   * Construct LoginTestController with accounts, identity, passwords.
   *
   * Retain injected controls/gateways; request handlers below perform HTTP validation
   * and delegate business rules. Construction itself does not authenticate a user or
   * grant access.
   */
  constructor(
    private readonly accounts: AccountControl,
    private readonly identity: IdentityGateway,
    private readonly passwords?: PasswordIdentityGateway,
  ) {}

  /**
   * Mount the browser login, provider signup and local onboarding endpoints.
   *
   * Serve presentation separately, then rate-limit session operations. All
   * cookie-authenticated mutations require same-origin requests; provider login never
   * assigns a local role, and onboarding permits only public stakeholder roles.
   */
  register(): Router {
    const router = Router();
    // GET / — Public presentation only; no credentials or business data are embedded.
    router.get("/", (_req, res) => {
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      );
      res.type("html").send(loginHtml);
    });
    // GET /style.css — Public presentation only; no credentials or business data are embedded.
    router.get("/style.css", (_req, res) => res.type("css").send(loginStyles));
    // GET /client.js — Public presentation only; no credentials or business data are embedded.
    router.get("/client.js", (_req, res) => res.type("js").send(loginScript));
    router.use(rateLimit(30));
    // POST /password — Same-origin mutation; validate inputs and apply provider or local-account checks below.
    router.post("/password", async (req, res) => {
      this.sameOrigin(req);
      requireCondition(
        this.passwords,
        503,
        "PASSWORD_AUTH_NOT_CONFIGURED",
        "Configure direct Supabase Auth and clear OIDC_DISCOVERY",
      );
      const input = credentials.parse(req.body);
      const session = await this.passwords.signInWithPassword(
        input.email,
        input.password,
      );
      // Return success only; reusable credentials stay in an HttpOnly, scoped cookie.
      res.cookie("login_test_token", session.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/login",
        maxAge: Math.min(session.expiresIn, 3600) * 1000,
      });
      res.json({ success: true });
    });
    // POST /signup — Same-origin mutation; validate inputs and apply provider or local-account checks below.
    router.post("/signup", async (req, res) => {
      this.sameOrigin(req);
      requireCondition(
        this.passwords,
        503,
        "PASSWORD_AUTH_NOT_CONFIGURED",
        "Configure direct Supabase Auth and clear OIDC_DISCOVERY",
      );
      const input = credentials
        .extend({ password: z.string().min(8).max(256) })
        .parse(req.body);
      await this.passwords.signUp(input.email, input.password);
      // Keep signup generic to avoid revealing whether a particular email already exists.
      res.json({
        message:
          "If signup is available for this address, check your email to confirm it, then log in. If already registered, log in instead. If email confirmation is disabled, you can log in immediately.",
      });
    });
    // POST /register — Same-origin mutation; validate inputs and apply provider or local-account checks below.
    router.post("/register", async (req, res) => {
      this.sameOrigin(req);
      const token = this.token(req.headers.cookie);
      requireCondition(token, 401, "AUTHENTICATION_REQUIRED", "Log in first");
      const input = accountRegistration.parse(req.body);
      // The schema excludes SYSTEM_ADMIN; privilege provisioning is not public onboarding.
      res.status(201).json({
        account: await this.accounts.register(
          token,
          input.displayName,
          input.role,
        ),
      });
    });
    // GET /session — HttpOnly-cookie identity plus current local account checks; absent/expired sessions are cleared.
    router.get("/session", async (req, res) => {
      const token = this.token(req.headers.cookie);
      if (!token) {
        res.json({ signedIn: false });
        return;
      }
      try {
        const identity = await this.identity.authenticate(token);
        try {
          const actor = await this.accounts.authenticate(token);
          res.json({
            signedIn: true,
            email: identity.email,
            account: actor.account,
          });
        } catch (error) {
          if (
            !(error instanceof AppError) ||
            error.code !== "REGISTRATION_REQUIRED"
          )
            throw error;
          res.json({
            signedIn: true,
            email: identity.email,
            registrationRequired: true,
          });
        }
      } catch (error) {
        if (error instanceof AppError && error.status === 401) {
          // Expired/revoked sessions return to the sign-in form instead of retaining a bad cookie.
          this.clear(res);
          res.json({ signedIn: false });
        } else throw error;
      }
    });
    // POST /logout — Same-origin mutation; validate inputs and apply provider or local-account checks below.
    router.post("/logout", async (req, res) => {
      this.sameOrigin(req);
      const token = this.token(req.headers.cookie);
      let providerSessionEnded = false;
      try {
        if (token) {
          try {
            providerSessionEnded = (
              await this.accounts.logout(
                await this.accounts.authenticate(token),
              )
            ).providerSessionEnded;
          } catch (error) {
            if (!(error instanceof AppError) || error.status !== 401)
              throw error;
            try {
              await this.identity.terminateSession(token);
              providerSessionEnded = true;
            } catch {
              /* Cookie is still cleared. */
            }
          }
        }
      } finally {
        this.clear(res);
      }
      res.json({ success: true, providerSessionEnded });
    });
    return router;
  }

  /**
   * Protect cookie-authenticated mutations against cross-site requests.
   *
   * Compare Origin with this request’s protocol/host. Missing or foreign Origin fails
   * closed; the browser’s same-origin fetch supplies the required header.
   */
  private sameOrigin(req: Request): void {
    requireCondition(
      req.headers.origin === `${req.protocol}://${req.get("host")}`,
      403,
      "ORIGIN_DENIED",
      "Use the login page for this action",
    );
  }

  /**
   * Expire the browser test’s scoped HttpOnly session cookie.
   *
   * Use the same /login path as creation so logout/expired-session cleanup removes the
   * actual cookie. This does not by itself revoke an API bearer token.
   */
  private clear(res: Response): void {
    res.clearCookie("login_test_token", { path: "/login" });
  }

  /**
   * Read the scoped browser session credential from the Cookie header.
   *
   * Decode only the named login cookie and treat malformed percent encoding as absent.
   * Provider and local-account verification still occur before protected session data
   * is returned.
   */
  private token(cookie?: string): string | undefined {
    const value = cookie
      ?.split(";")
      .map((v) => v.trim())
      .find((v) => v.startsWith("login_test_token="))
      ?.slice("login_test_token=".length);
    try {
      return value ? decodeURIComponent(value) : undefined;
    } catch {
      return undefined;
    }
  }
}
