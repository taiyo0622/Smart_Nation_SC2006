import assert from "node:assert/strict";
import { it } from "node:test";
import {
  automaticTravelBuffer,
  MAX_EFFECTIVE_TRAVEL_MINUTES,
} from "../src/domain/travelPolicy.js";
import { TravelControl } from "../src/controls/TravelControl.js";
import {
  centreFixture,
  contextFixture,
  TestRoutingGateway,
} from "./fixtures.js";
it("uses exact threshold precision for the automatic safety policy", () => {
  for (const [duration, buffer] of [
    [0, 5],
    [20, 5],
    [20.001, 10],
    [40, 10],
    [40.001, 15],
    [60, 15],
  ])
    assert.equal(automaticTravelBuffer(duration!), buffer);
  assert.equal(MAX_EFFECTIVE_TRAVEL_MINUTES, 60);
});
it("ignores saved buffer/limit overrides without modifying preferences", async () => {
  const routing = new TestRoutingGateway();
  const travel = new TravelControl(routing);
  const p = contextFixture().preferences;
  const centre = centreFixture();
  Object.assign(p, {
    origin_address: "Synthetic origin",
    origin_latitude: "1.3",
    origin_longitude: "103.8",
    buffer_minutes: 60,
    max_travel_minutes: 5,
  });
  const before = structuredClone(p);
  const result = await travel.computeTravel(
    p,
    centre,
    centre.sessions[0]!,
    "BUS",
  );
  assert.equal(result!.providerMinutes, 20.25);
  assert.equal(result!.bufferMinutes, 10);
  assert.equal(result!.effectiveMinutes, 30.25);
  assert.equal(result!.maxTravelMinutes, 60);
  assert.deepEqual(p, before);
});
