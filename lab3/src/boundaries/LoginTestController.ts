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
  constructor(
    private readonly accounts: AccountControl,
    private readonly identity: IdentityGateway,
    private readonly passwords?: PasswordIdentityGateway,
  ) {}

  register(): Router {
    const router = Router();
    router.get("/", (_req, res) => {
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      );
      res.type("html").send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>TuitionFinder — Login</title><link rel="stylesheet" href="/login/style.css"><script src="/login/client.js" defer></script></head>
<body><main><p class="eyebrow">TUITIONFINDER SG</p><h1>Welcome</h1><p>Sign in with your Supabase email and password.</p>
<form id="credentials"><label>Email<input name="email" type="email" autocomplete="username" required maxlength="254"></label><label>Password<input name="password" type="password" autocomplete="current-password" required maxlength="256"></label><button type="submit">Log in</button><button type="button" id="signup">Sign up</button></form>
<button id="logout" hidden>Log out</button><p id="status" role="status" aria-live="polite">Checking your session…</p><pre id="details" hidden></pre>
<form id="registration" hidden><h2>Complete your application account</h2><label>Display name<input name="displayName" required maxlength="100" autocomplete="name"></label><label>Account type<select name="role"><option value="PARENT">Parent</option><option value="TUITION_CENTRE">Tuition centre representative</option></select></label><button type="submit">Create application account</button></form>
<p class="note">Confirm your email after signing up, then return here and log in. Supabase manages passwords; this app does not store them. Sessions expire without automatic refresh.</p></main></body></html>`);
    });
    router.get("/style.css", (_req, res) =>
      res
        .type("css")
        .send(
          `body{font:17px/1.6 system-ui,sans-serif;background:#f2f5f9;color:#182337;margin:0;padding:48px 20px}main{max-width:600px;margin:auto;background:white;padding:36px;border-radius:20px;box-shadow:0 12px 40px #18233712}h1{font-size:34px;line-height:1.2}.eyebrow{font-size:12px;letter-spacing:2px;color:#496684}button{display:inline-block;background:#215ee6;color:white;border:0;border-radius:9px;padding:12px 22px;font:inherit;cursor:pointer;margin:8px 8px 8px 0}button:disabled{opacity:.5;cursor:wait}label{display:block;margin:16px 0}input,select{display:block;box-sizing:border-box;width:100%;font:inherit;padding:10px;border:1px solid #b7c2d3;border-radius:8px}[hidden]{display:none}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f2f5f9;padding:16px;border-radius:9px}.note{font-size:14px;color:#526174}`,
        ),
    );
    router.get("/client.js", (_req, res) =>
      res.type("js")
        .send(`// Confirmation redirects may contain credentials: discard them; use explicit password sign-in.
if (location.hash) history.replaceState(null, '', location.pathname);
const status = document.getElementById('status');
const details = document.getElementById('details');
const logout = document.getElementById('logout');
const form = document.getElementById('credentials');
const registration = document.getElementById('registration');
async function request(path, body) {
  const response = await fetch('/login/' + path, {method: body === undefined ? 'GET' : 'POST', headers: {'Content-Type':'application/json'}, ...(body === undefined ? {} : {body:JSON.stringify(body)})});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || 'Request failed; retry.');
  return data;
}
async function refresh() {
  const data = await request('session');
  status.textContent = !data.signedIn ? 'Enter your email and password to log in, or sign up.' : data.account ? 'Login successful — application account found.' : 'Signed in. Complete your application account below.';
  form.hidden = data.signedIn;
  logout.hidden = !data.signedIn;
  registration.hidden = !data.registrationRequired;
  details.hidden = !data.signedIn;
  details.textContent = data.signedIn ? JSON.stringify(data, null, 2) : '';
}
async function action(work) {
  document.querySelectorAll('button').forEach(button => button.disabled = true);
  status.textContent = 'Please wait…';
  try { await work(); } catch (error) { status.textContent = error.message; }
  finally { document.querySelectorAll('button').forEach(button => button.disabled = false); }
}
form.addEventListener('submit', event => {
  event.preventDefault();
  action(async () => { const values = Object.fromEntries(new FormData(form)); form.elements.password.value = ''; await request('password', values); await refresh(); });
});
document.getElementById('signup').addEventListener('click', () => {
  if (!form.reportValidity()) return;
  action(async () => { const values = Object.fromEntries(new FormData(form)); form.elements.password.value = ''; const data = await request('signup', values); status.textContent = data.message; });
});
registration.addEventListener('submit', event => {
  event.preventDefault();
  action(async () => { await request('register', Object.fromEntries(new FormData(registration))); await refresh(); });
});
logout.addEventListener('click', () => action(async () => { await request('logout', {}); await refresh(); }));
refresh().catch(error => status.textContent = error.message);`),
    );
    router.use(rateLimit(30));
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
      res.cookie("login_test_token", session.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/login",
        maxAge: Math.min(session.expiresIn, 3600) * 1000,
      });
      res.json({ success: true });
    });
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
      res.json({
        message:
          "If signup is available for this address, check your email to confirm it, then log in. If already registered, log in instead. If email confirmation is disabled, you can log in immediately.",
      });
    });
    router.post("/register", async (req, res) => {
      this.sameOrigin(req);
      const token = this.token(req.headers.cookie);
      requireCondition(token, 401, "AUTHENTICATION_REQUIRED", "Log in first");
      const input = accountRegistration.parse(req.body);
      res.status(201).json({
        account: await this.accounts.register(
          token,
          input.displayName,
          input.role,
        ),
      });
    });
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
          this.clear(res);
          res.json({ signedIn: false });
        } else throw error;
      }
    });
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
  private sameOrigin(req: Request): void {
    requireCondition(
      req.headers.origin === `${req.protocol}://${req.get("host")}`,
      403,
      "ORIGIN_DENIED",
      "Use the login page for this action",
    );
  }
  private clear(res: Response): void {
    res.clearCookie("login_test_token", { path: "/login" });
  }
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
