import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CentreLessonTable } from "../src/components/CentreLessonTable";
import type { TuitionCentre } from "../src/types";
vi.mock("../src/components/LessonSaveButton", () => ({
  LessonSaveButton: ({ sessionId }: { sessionId: string }) => (
    <button>Add {sessionId}</button>
  ),
}));
afterEach(cleanup);
const centre: TuitionCentre = {
  place_id: null,
  owner_account_id: null,
  business_identifier: null,
  address: "Address",
  postal_code: null,
  latitude: null,
  longitude: null,
  region: "CENTRAL",
  levels_offered: ["P2", "P3"],
  subjects_offered: ["ENGLISH", "MATHEMATICS"],
  is_public: true,
  offering_source: "CENTRE_MANAGED",
  approved: true,
  centre_id: "one",
  name: "Centre",
  fee_per_month: null,
  offerings: [
    {
      subject: "ENGLISH",
      level: "P2",
      tutoringType: "GROUP",
      hourlyRate: 35,
      feeComments: "Materials included",
    },
    {
      subject: "MATHEMATICS",
      level: "P3",
      tutoringType: "INDIVIDUAL",
      hourlyRate: 50,
    },
  ],
  sessions: [
    {
      session_id: "english",
      centre_id: "one",
      subject: "ENGLISH",
      level: "P2",
      tutoring_type: "GROUP",
      day: "MONDAY",
      start_time: "15:00",
      end_time: "16:00",
    },
    {
      session_id: "math",
      centre_id: "one",
      subject: "MATHEMATICS",
      level: "P3",
      tutoring_type: "INDIVIDUAL",
      day: "TUESDAY",
      start_time: "15:00",
      end_time: "16:00",
    },
    {
      session_id: "retired",
      centre_id: "one",
      subject: "SCIENCE",
      level: "P4",
      day: "FRIDAY",
      start_time: "15:00",
      end_time: "16:00",
      is_active: false,
    },
  ],
};
it("filters only the centre timetable, keeps exact fees/notes, and offers dependent options without a child filter", () => {
  render(<CentreLessonTable centre={centre} />);
  expect(screen.getAllByRole("row")).toHaveLength(3);
  expect(screen.getByText("Fee notes: Materials included")).toBeTruthy();
  expect(screen.queryByRole("option", { name: "Science" })).toBeNull();
  expect(screen.queryByLabelText(/child/i)).toBeNull();
  fireEvent.change(screen.getByLabelText("Subject"), {
    target: { value: "ENGLISH" },
  });
  expect(screen.getAllByRole("row")).toHaveLength(2);
  expect(
    within(screen.getByLabelText("Academic year"))
      .getAllByRole("option")
      .map((o) => o.textContent),
  ).toEqual(["All years", "P2"]);
  expect(
    within(screen.getByLabelText("Lesson day"))
      .getAllByRole("option")
      .map((o) => o.textContent),
  ).toEqual(["All days", "Monday"]);
  expect(screen.getByRole("cell", { name: /S\$35\/hour/ })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Add math" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(screen.getAllByRole("row")).toHaveLength(3);
  expect(screen.getByRole("button", { name: "Add math" })).toBeTruthy();
});
it("resets filters when navigating to another centre and recovers vanished options after refresh", () => {
  const view = render(<CentreLessonTable centre={centre} />);
  fireEvent.change(screen.getByLabelText("Lesson day"), {
    target: { value: "MONDAY" },
  });
  view.rerender(
    <CentreLessonTable
      centre={{ ...centre, sessions: [centre.sessions[1]!] }}
    />,
  );
  expect((screen.getByLabelText("Lesson day") as HTMLSelectElement).value).toBe(
    "",
  );
  expect(screen.getByRole("button", { name: "Add math" })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Subject"), {
    target: { value: "MATHEMATICS" },
  });
  view.rerender(
    <CentreLessonTable centre={{ ...centre, centre_id: "another" }} />,
  );
  expect((screen.getByLabelText("Subject") as HTMLSelectElement).value).toBe(
    "",
  );
  expect(screen.getAllByRole("row")).toHaveLength(3);
});
it("shows a clear empty timetable without fabricated fee rows or filters", () => {
  render(<CentreLessonTable centre={{ ...centre, sessions: [] }} />);
  expect(screen.getByText("No published timetable available.")).toBeTruthy();
  expect(screen.queryByRole("table")).toBeNull();
  expect(screen.queryByRole("combobox")).toBeNull();
});
