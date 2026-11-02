import assert from "node:assert/strict";
import { it } from "node:test";
import { DiscoveryControl } from "../src/controls/DiscoveryControl.js";
import type { CentreRepository } from "../src/repositories/CentreRepository.js";
import { AppError } from "../src/domain/errors.js";
import { centreFixture } from "./fixtures.js";

it("returns public local centre details and a URL-based Google Maps link", async () => {
  const centre = centreFixture({
    name: "Local centre",
    address: "1 Test Road Singapore 123456",
    phone_number: "61234567",
    description: "A local description",
    opening_hours: { notes: "Mon-Fri 2-9 pm" },
  });
  let reads = 0;
  const control = new DiscoveryControl({
    byId: async () => {
      reads++;
      return centre;
    },
  } as unknown as CentreRepository);

  const result = await control.loadCentreDetails(centre.centre_id);
  assert.equal(reads, 1);
  assert.equal(result.centre.name, "Local centre");
  assert.equal(result.centre.phone_number, "61234567");
  assert.equal(result.centre.description, "A local description");
  assert.deepEqual(result.centre.opening_hours, { notes: "Mon-Fri 2-9 pm" });
  assert.equal(result.regionSource, "PUBLISHED");
  assert.match(result.mapUrl, /^https:\/\/www\.google\.com\/maps\/search/);
  assert.equal("snapshot" in result, false);
  assert.equal("providerState" in result, false);
  assert.equal("owner_account_id" in result.centre, false);
  assert.equal("current_approved_registration_id" in result.centre, false);
});

it("still applies the public local-centre visibility check", async () => {
  const control = new DiscoveryControl({
    byId: async () => {
      throw new AppError(404, "CENTRE_NOT_FOUND", "Centre not found");
    },
  } as unknown as CentreRepository);
  await assert.rejects(control.loadCentreDetails("missing"), {
    code: "CENTRE_NOT_FOUND",
  });
});
