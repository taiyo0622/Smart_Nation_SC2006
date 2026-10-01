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
  constructor(protected readonly accounts: AccountControl) {}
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
  protected protectedAction(
    action: ProtectedAction,
    role?: Role,
  ): RequestHandler {
    return async (request, response) => {
      response.setHeader("Cache-Control", "no-store");
      const actor = await this.accounts.authenticate(this.bearer(request));
      this.accounts.authorise(actor.account, role);
      const result = await action(actor, request, response);
      if (!response.headersSent) response.json(result ?? { success: true });
    };
  }
  protected id(request: Request, key = "id"): string {
    return uuid.parse(request.params[key]);
  }
}
