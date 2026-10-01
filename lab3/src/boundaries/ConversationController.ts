import { Router } from "express";
import { z } from "zod";
import type { AccountControl } from "../controls/AccountControl.js";
import type { ConversationControl } from "../controls/ConversationControl.js";
import { messageData, pageData, uuid } from "../domain/validation.js";
import { HttpController } from "./HttpController.js";

/** ConversationView → ConversationControl (UC-12), without administrator content access. */
export class ConversationController extends HttpController {
  /**
   * Construct ConversationController with accounts, conversations.
   *
   * Retain injected controls/gateways; request handlers below perform HTTP validation
   * and delegate business rules. Construction itself does not authenticate a user or
   * grant access.
   */
  constructor(
    accounts: AccountControl,
    private readonly conversations: ConversationControl,
  ) {
    super(accounts);
  }

  /**
   * Mount the Conversation HTTP operations.
   *
   * Each handler validates route/query/body data, applies its declared stakeholder
   * guard and delegates to the named control. Controls recheck ownership and
   * transactional state; errors are translated by the application-wide handler.
   */
  register(): Router {
    const router = Router();
    // GET / — Stakeholders: PARENT, TUITION_CENTRE. Token/role checks run before input parsing.
    router.get(
      "/",
      this.protectedAction(
        async (actor, req) => {
          const query = z
            .strictObject({
              limit: z.coerce.number().int().min(1).max(100).default(50),
              offset: z.coerce.number().int().nonnegative().default(0),
            })
            .parse(req.query);
          return this.conversations.inbox(actor, query.limit, query.offset);
        },
        ["PARENT", "TUITION_CENTRE"],
      ),
    );
    // POST / — Stakeholders: PARENT. Token/role checks run before input parsing.
    router.post(
      "/",
      this.protectedAction(async (actor, req, res) => {
        res.status(201);
        const data = z.strictObject({ centreId: uuid }).parse(req.body);
        return this.conversations.openConversation(actor, data.centreId);
      }, "PARENT"),
    );
    // GET /:id/messages — Stakeholders: PARENT, TUITION_CENTRE. Token/role checks run before input parsing.
    router.get(
      "/:id/messages",
      this.protectedAction(
        async (actor, req) => {
          const query = pageData.parse(req.query);
          return this.conversations.readHistory(
            actor,
            this.id(req),
            query.limit,
            query.before,
            query.beforeMessageId,
          );
        },
        ["PARENT", "TUITION_CENTRE"],
      ),
    );
    // POST /:id/messages — Stakeholders: PARENT, TUITION_CENTRE. Token/role checks run before input parsing.
    router.post(
      "/:id/messages",
      this.protectedAction(
        async (actor, req, res) => {
          res.status(201);
          return this.conversations.sendMessage(
            actor,
            this.id(req),
            messageData.parse(req.body),
          );
        },
        ["PARENT", "TUITION_CENTRE"],
      ),
    );
    // POST /:id/read — Stakeholders: PARENT, TUITION_CENTRE. Token/role checks run before input parsing.
    router.post(
      "/:id/read",
      this.protectedAction(
        async (actor, req) => {
          const data = z
            .strictObject({ throughMessageId: uuid })
            .parse(req.body);
          return this.conversations.markRead(
            actor,
            this.id(req),
            data.throughMessageId,
          );
        },
        ["PARENT", "TUITION_CENTRE"],
      ),
    );
    return router;
  }
}
