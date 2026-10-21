import assert from "node:assert/strict";
import { it } from "node:test";
import { OneMapGateway } from "../src/gateways/OneMapGateway.js";
it("labels the closest nearby address and does not cache device coordinates", async () => {
  let calls = 0;
  const gateway = new OneMapGateway("synthetic-token", async (url, init) => {
    calls++;
    const parsed = new URL(String(url));
    assert.equal(parsed.pathname, "/api/public/revgeocode");
    assert.equal(parsed.searchParams.get("buffer"), "100");
    assert.ok((init?.headers as Record<string, string>).Authorization);
    return Response.json({
      GeocodeInfo: [
        {
          BUILDINGNAME: "Far",
          ROAD: "OTHER ROAD",
          BLOCK: "1",
          POSTALCODE: "123456",
          LATITUDE: "1.301",
          LONGITUDE: "103.801",
        },
        {
          BUILDINGNAME: "NIL",
          ROAD: "NEAR ROAD",
          BLOCK: "2",
          POSTALCODE: "654321",
          LATITUDE: "1.3",
          LONGITUDE: "103.8",
        },
      ],
    });
  });
  for (let n = 0; n < 2; n++)
    assert.equal(
      await gateway.reverseAddress({ latitude: 1.3, longitude: 103.8 }),
      "2 NEAR ROAD, Singapore 654321",
    );
  assert.equal(calls, 2);
});
it("keeps no-result and provider-failure outcomes distinct", async () => {
  const empty = new OneMapGateway("synthetic-token", async () =>
    Response.json({ GeocodeInfo: [] }),
  );
  assert.equal(
    await empty.reverseAddress({ latitude: 1.3, longitude: 103.8 }),
    null,
  );
  const bad = new OneMapGateway(
    "synthetic-token",
    async () => new Response("provider detail", { status: 500 }),
  );
  await assert.rejects(
    () => bad.reverseAddress({ latitude: 1.3, longitude: 103.8 }),
    { code: "ONEMAP_UNAVAILABLE" },
  );
});
it("validates the reverse proxy and returns no-store labels without exposing coordinates", async () => {
  const { createApp } = await import("../src/app.js");
  const { once } = await import("node:events");
  let calls = 0;
  const server = createApp({
    maps: {
      search: async () => [],
      planningRegion: async () => ({
        planningArea: null,
        region: null,
        source: "OneMap / URA",
      }),
      reverseAddress: async () => {
        calls++;
        return "Nearby building";
      },
    },
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${(server.address() as import("node:net").AddressInfo).port}/api/maps/reverse`;
  try {
    for (const body of [
      { latitude: 0, longitude: 0 },
      { latitude: 1.3, longitude: 103.8, token: "bad" },
    ])
      assert.equal(
        (
          await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          })
        ).status,
        400,
      );
    assert.equal(calls, 0);
    const result = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ latitude: 1.3, longitude: 103.8 }),
    });
    assert.equal(result.headers.get("cache-control"), "no-store");
    assert.deepEqual(await result.json(), { address: "Nearby building" });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
