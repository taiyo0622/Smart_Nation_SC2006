import assert from "node:assert/strict";
import { it } from "node:test";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import express from "express";
import { SearchPreferencesBoundary } from "../src/boundaries/SearchPreferencesBoundary.js";
import { errorHandler } from "../src/boundaries/middleware.js";
import type { AccountControl } from "../src/controls/AccountControl.js";
import type { PreferenceControl } from "../src/controls/PreferenceControl.js";
import type { MatchingControl } from "../src/controls/MatchingControl.js";

it("reports saved-mode/recompute failure without repeating the successful mutation", async () => {
  let saves = 0,
    matches = 0;
  const accounts = {
    authenticate: async () => ({ account: { role: "PARENT" } }),
    authorise: () => {},
  } as unknown as AccountControl;
  const preferences = {
    setPrimaryMode: async () => {
      saves++;
    },
  } as unknown as PreferenceControl;
  const matching = {
    findMatches: async () => {
      matches++;
      throw Error("synthetic routing interruption");
    },
  } as unknown as MatchingControl;
  const app = express();
  app.use(express.json());
  app.use(
    new SearchPreferencesBoundary(accounts, preferences, matching).register(),
  );
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const response = await fetch(
      `http://127.0.0.1:${(server.address() as AddressInfo).port}/15b04c09-3205-4bc1-941f-376d89c53c1e/preferences/primary-mode`,
      {
        method: "PATCH",
        headers: {
          Authorization: "Bearer synthetic",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ mode: "BUS", confirmed: true }),
      },
    );
    assert.equal(response.status, 409);
    assert.equal(
      (await response.json()).error.code,
      "PRIMARY_MODE_SAVED_RECOMPUTE_FAILED",
    );
    assert.equal(saves, 1);
    assert.equal(matches, 1);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
