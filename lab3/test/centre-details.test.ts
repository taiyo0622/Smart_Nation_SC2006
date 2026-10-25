import assert from "node:assert/strict";
import { once } from "node:events";
import { it } from "node:test";
import express from "express";
import { DiscoveryControl } from "../src/controls/DiscoveryControl.js";
import { DiscoveryBoundary } from "../src/boundaries/DiscoveryBoundary.js";
import { errorHandler } from "../src/boundaries/middleware.js";
import { AppError } from "../src/domain/errors.js";
import type { CentreRepository } from "../src/repositories/CentreRepository.js";
import type { MapsGateway } from "../src/gateways/OneMapGateway.js";
import type { PlacesSnapshot } from "../src/domain/types.js";
import type { PlacesGateway } from "../src/gateways/ports.js";
import { GooglePlacesGateway } from "../src/gateways/GooglePlacesGateway.js";
import { centreFixture, TestPlacesGateway } from "./fixtures.js";
const providerSnapshot: PlacesSnapshot = {
  placeId: "server-held-id",
  name: "Synthetic provider",
  address: null,
  coordinate: null,
  rating: 4.2,
  reviewCount: 5,
  phone: null,
  openingHours: null,
  postalCode: null,
  source: "Synthetic",
  retrievedAt: "2026-10-25T01:00:00Z",
  attributions: [],
};
function fixture() {
  const centre = centreFixture({
    place_id: "server-held-id",
    phone_number: "61234567",
    opening_hours: { notes: "Mon–Fri 2–9 pm" },
    updated_at: "2026-10-25T01:00:00Z",
  });
  let publicRead = true,
    placesCalls = 0,
    mapsCalls = 0;
  const places: PlacesGateway = new TestPlacesGateway();
  places.getDetails = async () => {
    placesCalls++;
    return providerSnapshot;
  };
  const control = new DiscoveryControl(
    {
      byId: async () => {
        if (!publicRead)
          throw new AppError(404, "CENTRE_NOT_FOUND", "Centre not found");
        return centre;
      },
    } as unknown as CentreRepository,
    places,
    {
      planningRegion: async () => {
        mapsCalls++;
        return { region: "CENTRAL", planningArea: "Synthetic" };
      },
    } as unknown as MapsGateway,
  );
  return {
    centre,
    control,
    places,
    hide: () => {
      publicRead = false;
    },
    calls: () => ({ placesCalls, mapsCalls }),
  };
}
it("returns published local details without waiting for either provider and excludes internal linkage", async () => {
  const f = fixture();
  f.places.getDetails = () => new Promise(() => {});
  const result = await f.control.loadCentreDetails(f.centre.centre_id, false);
  assert.equal(result.centre.phone_number, "61234567");
  assert.deepEqual(result.centre.opening_hours, { notes: "Mon–Fri 2–9 pm" });
  assert.equal(result.providerState, "NOT_REQUESTED");
  assert.equal(result.regionSource, "PUBLISHED");
  assert.equal(result.snapshot, null);
  assert.equal("owner_account_id" in result.centre, false);
  assert.equal("current_approved_registration_id" in result.centre, false);
  assert.deepEqual(f.calls(), { placesCalls: 0, mapsCalls: 0 });
  assert.match(result.mapUrl, /^https:\/\/www.google.com\/maps\/search/);
});
it("distinguishes no provider linkage, missing configuration and transient failure without losing local data", async () => {
  const f = fixture();
  f.centre.place_id = null;
  assert.equal(
    (await f.control.loadCentreProviderDetails(f.centre.centre_id))
      .providerState,
    "NOT_LINKED",
  );
  assert.equal(f.calls().placesCalls, 0);
  f.centre.place_id = "server-held-id";
  f.places.getDetails = async () => {
    throw new AppError(503, "PLACES_NOT_CONFIGURED", "safe");
  };
  assert.deepEqual(
    await f.control.loadCentreProviderDetails(f.centre.centre_id),
    { snapshot: null, providerState: "NOT_CONFIGURED", retryAvailable: false },
  );
  f.places.getDetails = async () => {
    throw new Error("upstream secret must not appear");
  };
  assert.deepEqual(
    await f.control.loadCentreProviderDetails(f.centre.centre_id),
    { snapshot: null, providerState: "UNAVAILABLE", retryAvailable: true },
  );
  const result = await f.control.loadCentreDetails(f.centre.centre_id);
  assert.equal(result.providerState, "UNAVAILABLE");
  assert.equal(result.centre.phone_number, "61234567");
});
it("targets only the server-held provider reference and rechecks public visibility before retry", async () => {
  const f = fixture();
  const seen: string[] = [];
  const snapshot = providerSnapshot;
  f.places.getDetails = async (id: string) => {
    seen.push(id);
    return { ...snapshot, reviewCount: 0, phone: null };
  };
  assert.equal(
    (await f.control.loadCentreProviderDetails(f.centre.centre_id)).snapshot
      ?.reviewCount,
    0,
  );
  assert.deepEqual(seen, ["server-held-id"]);
  assert.equal(f.calls().mapsCalls, 0);
  f.hide();
  await assert.rejects(
    f.control.loadCentreProviderDetails(f.centre.centre_id),
    (e: unknown) => e instanceof AppError && e.status === 404,
  );
  assert.equal(seen.length, 1);
});
it("keeps the legacy enriched default details call compatible", async () => {
  const f = fixture();
  assert.equal(
    (await f.control.loadCentreDetails(f.centre.centre_id)).providerState,
    "AVAILABLE",
  );
  assert.deepEqual(f.calls(), { placesCalls: 1, mapsCalls: 1 });
});
it("normalizes contact, hours, zero count and attribution without requesting review text", async () => {
  const original = globalThis.fetch;
  let mask = "";
  globalThis.fetch = async (_url, options) => {
    mask = (options!.headers as Record<string, string>)["X-Goog-FieldMask"]!;
    return Response.json({
      id: "provider-id",
      nationalPhoneNumber: "61234567",
      userRatingCount: 0,
      regularOpeningHours: { weekdayDescriptions: ["Monday: 2–9 pm"] },
      attributions: [
        { provider: "Example", providerUri: "https://example.org" },
      ],
    });
  };
  try {
    const result = await new GooglePlacesGateway(
      "synthetic-test-key",
    ).getDetails("provider-id");
    assert.equal(result.phone, "61234567");
    assert.equal(result.reviewCount, 0);
    assert.deepEqual(result.openingHours, ["Monday: 2–9 pm"]);
    assert.equal(result.source, "Google Places");
    assert.ok(Date.parse(result.retrievedAt));
    assert.equal(result.attributions.length, 1);
    assert.ok(!mask.split(",").includes("reviews"));
  } finally {
    globalThis.fetch = original;
  }
});
it("validates local-only/targeted public HTTP reads and does not accept an alternate linkage", async () => {
  const f = fixture(),
    app = express();
  app.use("/api/centres", new DiscoveryBoundary(f.control).register());
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as import("node:net").AddressInfo).port}/api/centres`;
  try {
    const local = await fetch(
      `${base}/${f.centre.centre_id}?includeProvider=false`,
    );
    assert.equal(local.status, 200);
    assert.equal((await local.json()).providerState, "NOT_REQUESTED");
    assert.deepEqual(f.calls(), { placesCalls: 0, mapsCalls: 0 });
    assert.equal(
      (await fetch(`${base}/${f.centre.centre_id}?includeProvider=maybe`))
        .status,
      400,
    );
    const response = await fetch(
      `${base}/${f.centre.centre_id}/provider-details?placeId=attacker-choice`,
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal((await response.json()).providerState, "AVAILABLE");
    assert.equal((await fetch(`${base}/invalid/provider-details`)).status, 400);
    f.hide();
    assert.equal(
      (await fetch(`${base}/${f.centre.centre_id}/provider-details`)).status,
      404,
    );
  } finally {
    server.close();
    await once(server, "close");
  }
});
