import type { Request, RequestHandler, Response } from "express";
import { requireCondition } from "../domain/errors.js";
import type { ActorContext, Role } from "../domain/types.js";
import { uuid } from "../domain/validation.js";
import type { AccountControl } from "../controls/AccountControl.js";

export type ProtectedAction = (
  actor: ActorContext,
  request: Request,
  response: Response,
) => Promise<unknown>;
/** Shared HTTP boundary mechanics; domain orchestration remains in named control classes. */
export abstract class HttpController {
  /**
   * Construct HttpController with accounts.
   *
   * Retain injected controls/gateways; request handlers below perform HTTP validation
   * and delegate business rules. Construction itself does not authenticate a user or
   * grant access.
   */
  constructor(protected readonly accounts: AccountControl) {}
  /**
   * Extract a single bearer credential from the Authorization header.
   *
   * Reject missing/malformed headers with 401; cookie authentication is limited to the
   * separate login boundary and is not accepted implicitly by API controllers.
   */
  protected bearer(request: Request): string {
    const match = /^Bearer ([^\s]+)$/i.exec(
      request.headers.authorization ?? "",
    );
    requireCondition(
      match,
      401,
      "AUTHENTICATION_REQUIRED",
      "Provide a Supabase bearer access token",
    );
    return match[1]!;
  }

  /**
   * Wrap an endpoint with token, account and stakeholder authorization.
   *
   * Authenticate before parsing endpoint data or calling its control. Pass the trusted
   * actor to the action and serialize its result only if it has not already sent a
   * response; errors flow to the shared safe handler.
   */
  protected protectedAction(
    action: ProtectedAction,
    role?: Role | readonly Role[],
  ): RequestHandler {
    return async (request, response) => {
      response.setHeader("Cache-Control", "no-store");
      const actor = await this.accounts.authenticate(this.bearer(request));
      this.accounts.authorise(actor.account, role);
      const result = await action(actor, request, response);
      if (!response.headersSent) response.json(result ?? { success: true });
    };
  }

  /**
   * Validate a route identifier before passing it into a use-case control.
   *
   * Use the shared UUID schema and optionally select a named parameter. Ownership is
   * enforced later by the control/repository, not by UUID validity alone.
   */
  protected id(request: Request, key = "id"): string {
    return uuid.parse(request.params[key]);
  }
}
