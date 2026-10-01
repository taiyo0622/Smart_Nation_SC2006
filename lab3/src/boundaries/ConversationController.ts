import { Router } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type { ConversationControl } from "../controls/ConversationControl.js";
import { messageData, pageData, uuid } from "../domain/validation.js";
import { HttpController } from "./HttpController.js";

/** ConversationView → ConversationControl (UC-12), without administrator content access. */
export class ConversationController extends HttpController {
  constructor(
    accounts: AccountControl,
    private readonly conversations: ConversationControl,
  ) {
    super(accounts);
  }
  register(): Router {
    const router = Router();
    router.get(
      "/",
      this.protectedAction(async (actor, req) => {
        const query = z
          .strictObject({
            limit: z.coerce.number().int().min(1).max(100).default(50),
            offset: z.coerce.number().int().nonnegative().default(0),
          })
          .parse(req.query);
        return this.conversations.inbox(actor, query.limit, query.offset);
      }),
    );
    router.post(
      "/",
      this.protectedAction(async (actor, req, res) => {
        res.status(201);
        const data = z.strictObject({ centreId: uuid }).parse(req.body);
        return this.conversations.openConversation(actor, data.centreId);
      }, "PARENT"),
    );
    router.get(
      "/:id/messages",
      this.protectedAction(async (actor, req) => {
        const query = pageData.parse(req.query);
        return this.conversations.readHistory(
          actor,
          this.id(req),
          query.limit,
          query.before,
          query.beforeMessageId,
        );
      }),
    );
    router.post(
      "/:id/messages",
      this.protectedAction(async (actor, req, res) => {
        res.status(201);
        return this.conversations.sendMessage(
          actor,
          this.id(req),
          messageData.parse(req.body),
        );
      }),
    );
    router.post(
      "/:id/read",
      this.protectedAction(async (actor, req) => {
        const data = z.strictObject({ throughMessageId: uuid }).parse(req.body);
        return this.conversations.markRead(
          actor,
          this.id(req),
          data.throughMessageId,
        );
      }),
    );
    return router;
  }
}
