import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { clockTime, timeRange, singaporeTime } from "../src/timeDisplay";
import { TimeInput } from "../src/components/TimeInput";
import { slot } from "../src/components/ResultCard";
afterEach(cleanup);
it.each([
  ["00:00", "12:00 AM"],
  ["12:00", "12:00 PM"],
  ["23:59:59", "11:59 PM"],
  ["09:05:00.000000", "9:05 AM"],
  ["15:30", "3:30 PM"],
  ["24:00", "Time unavailable"],
  ["bad", "Time unavailable"],
  [null, "Not recorded"],
])(
  "formats recurring value %s without changing its meaning",
  (input, expected) => {
    expect(clockTime(input)).toBe(expected);
  },
);
it("formats matching schedules through the same noon/midnight rules", () => {
  expect(timeRange("00:00:00", "12:00:00")).toBe("12:00 AM–12:00 PM");
  expect(
    slot({ day: "MONDAY", start_time: "00:00:00", end_time: "12:00:00" }),
  ).toBe("Monday 12:00 AM–12:00 PM");
  expect(singaporeTime("2026-10-25T16:00:00Z")).toBe("12:00 AM");
});
it("keeps native values and error descriptions with an associated AM/PM preview", () => {
  render(
    <>
      <p id="error">Check time</p>
      <TimeInput
        aria-label="Start time"
        aria-describedby="error"
        value="16:30"
        readOnly
      />
    </>,
  );
  const input = screen.getByLabelText("Start time") as HTMLInputElement;
  expect(input.value).toBe("16:30");
  expect(input.type).toBe("time");
  const descriptions = input.getAttribute("aria-describedby")!.split(" ");
  expect(descriptions[0]).toBe("error");
  expect(document.getElementById(descriptions[1]!)?.textContent).toBe(
    "4:30 PM",
  );
});
