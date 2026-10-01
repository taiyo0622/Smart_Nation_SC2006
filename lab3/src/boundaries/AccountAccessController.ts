import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import { requireCondition } from "../domain/errors.js";
import type { OidcIdentityGateway } from "../gateways/OidcIdentityGateway.js";
import { accountRegistration } from "../domain/validation.js";
import { HttpController } from "./HttpController.js";

/** AccountAccessView → AccountControl (UC-01/02 and centre signup entry UC-10). */
export class AccountAccessController extends HttpController {
  /**
   * Construct AccountAccessController with accounts, oidc.
   *
   * Retain injected controls/gateways; request handlers below perform HTTP validation
   * and delegate business rules. Construction itself does not authenticate a user or
   * grant access.
   */
  constructor(
    accounts: AccountControl,
    private readonly oidc?: OidcIdentityGateway,
  ) {
    super(accounts);
  }

  /**
   * Complete legacy OAuth login only for the originating browser state.
   *
   * Validate callback fields and match HttpOnly state before code exchange. Denial
   * cancels the pending flow; the browser test flag receives a scoped cookie and fixed
   * redirect, while API clients receive JSON credentials.
   */
  readonly completeLogin: RequestHandler = async (req, res) => {
    requireCondition(
      this.oidc,
      503,
      "OIDC_NOT_CONFIGURED",
      "Configure OIDC first",
    );
    const query = z
      .strictObject({
        code: z.string().min(1).max(2000).optional(),
        state: z.string().min(20).max(200),
        error: z.string().max(200).optional(),
        error_description: z.string().max(2000).optional(),
      })
      .parse(req.query);
    const cookie = req.headers.cookie
      ?.split(";")
      .map((v) => v.trim())
      .find((v) => v.startsWith("oidc_state="))
      ?.slice("oidc_state=".length);
    requireCondition(
      cookie === query.state,
      401,
      "INVALID_AUTH_STATE",
      "Login state does not match this browser",
    );
    res.clearCookie("oidc_state", { path: "/" });
    if (query.error) {
      this.oidc.cancelLogin(query.state);
      requireCondition(
        false,
        401,
        "AUTH_CANCELLED",
        "Provider login was cancelled or denied; retry",
      );
    }
    requireCondition(
      query.code,
      400,
      "AUTH_CODE_REQUIRED",
      "The provider did not return an authorization code",
    );
    const login = await this.oidc.completeLogin(query.code, query.state);
    const browserState = req.headers.cookie
      ?.split(";")
      .map((v) => v.trim())
      .find((v) => v.startsWith("oidc_browser="))
      ?.slice("oidc_browser=".length);
    res.clearCookie("oidc_browser", { path: "/" });
    if (browserState === query.state) {
      res.cookie("login_test_token", login.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/login",
        maxAge: Math.min(login.expiresIn, 3600) * 1000,
      });
      res.redirect(303, "/login");
      return;
    }
    res.json(login);
  };
  /**
   * Mount provider-login and local-account access operations.
   *
   * OAuth endpoints manage short-lived state; registration/invitation acceptance verify
   * provider identity. Login/me/logout use the shared protected-action wrapper and
   * current database authorization.
   */
  register(): Router {
    const router = Router();
    // GET /begin — Provider/browser operation; see the checks inside this handler.
    router.get("/begin", async (req, res) => {
      requireCondition(
        this.oidc,
        503,
        "OIDC_NOT_CONFIGURED",
        "Configure OIDC or sign in through the Supabase frontend SDK",
      );
      const login = await this.oidc.beginLogin();
      res.cookie("oidc_state", login.state, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 600000,
        path: "/",
      });
      if (req.query.browser === "1") {
        res.cookie("oidc_browser", login.state, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          maxAge: 600000,
          path: "/",
        });
      } else {
        res.clearCookie("oidc_browser", { path: "/" });
      }
      res.redirect(login.url);
    });
    // GET /callback — Provider/browser operation; see the checks inside this handler.
    router.get("/callback", this.completeLogin);
    // POST /register — Provider/browser operation; see the checks inside this handler.
    router.post("/register", async (req, res) => {
      const data = accountRegistration.parse(req.body);
      res
        .status(201)
        .json(
          await this.accounts.register(
            this.bearer(req),
            data.displayName,
            data.role,
          ),
        );
    });
    // POST /accept-invitation — Provider/browser operation; see the checks inside this handler.
    router.post("/accept-invitation", async (req, res) => {
      res.json(await this.accounts.acceptInvitation(this.bearer(req)));
    });
    // POST /login — Any active supported stakeholder; the control enforces operation-specific ownership.
    router.post(
      "/login",
      this.protectedAction(async (actor) => ({ account: actor.account })),
    );
    // GET /me — Any active supported stakeholder; the control enforces operation-specific ownership.
    router.get(
      "/me",
      this.protectedAction(async (actor) => ({ account: actor.account })),
    );
    // POST /logout — Any active supported stakeholder; the control enforces operation-specific ownership.
    router.post(
      "/logout",
      this.protectedAction(async (actor) => this.accounts.logout(actor)),
    );
    return router;
  }
}
