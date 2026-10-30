import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import {
  ChildSwitcher,
  SearchProfileBar,
} from "../src/components/SearchProfileBar";

const env = vi.hoisted(() => ({
  select: vi.fn(),
  preferences: null as null | Record<string, unknown>,
}));
vi.mock("../src/contexts/ChildContext", () => ({
  useChildren: () => ({
    selected: {
      child_id: "p2",
      name: "Primary Two",
      level: "P2",
      subjects: ["MATHEMATICS"],
    },
    children: [
      { child_id: "p2", name: "Primary Two", level: "P2" },
      { child_id: "s3", name: "Sec Three", level: "S3" },
    ],
    select: env.select,
  }),
}));
vi.mock("../src/contexts/PreferenceContext", () => ({
  useOptionalPreferences: () => env.preferences,
}));
const saved = {
  subject: "MATHEMATICS",
  budget: 50,
  budgetUnit: "HOURLY",
  preferredRegions: ["CENTRAL", "NORTH"],
  availabilitySlots: [
    { day: "MONDAY", startTime: "15:00", endTime: "18:00" },
    { day: "WEDNESDAY", startTime: "15:00", endTime: "18:00" },
  ],
  origin: { address: "480 Lorong 6", latitude: 1.33, longitude: 103.85 },
  rankingPriorities: ["TRAVEL_TIME", "MONTHLY_FEE"],
};
const renderBar = () =>
  render(
    <MemoryRouter>
      <SearchProfileBar />
    </MemoryRouter>,
  );
afterEach(cleanup);
beforeEach(() => {
  env.select.mockReset();
  env.preferences = {
    loaded: true,
    preferenceAction: null,
    saved,
    originLabel: (address: string) => address,
  };
});

it("shows who the search is for and the saved settings in use", () => {
  renderBar();
  expect(screen.getByText("Searching and saving for")).toBeTruthy();
  expect(screen.getByText("PT")).toBeTruthy();
  const chips = screen.getByRole("list", {
    name: "Primary Two's search preferences in use",
  });
  expect(chips.textContent).toContain("Mathematics");
  expect(chips.textContent).toContain("Central, North");
  expect(chips.textContent).toContain("Mon, Wed 3:00 PM–6:00 PM");
  expect(chips.textContent).toContain("From 480 Lorong 6");
  expect(chips.textContent).toContain("Up to S$50/hour");
  expect(chips.textContent).toContain("Sorted by travel time, then fee");
  expect(screen.getByRole("link", { name: "Edit preferences" })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Selected child"), {
    target: { value: "s3" },
  });
  expect(env.select).toHaveBeenCalledWith("s3");
});
it("summarises any-time searches and asks for setup when nothing is saved", () => {
  env.preferences!.saved = {
    ...saved,
    budget: null,
    preferredRegions: ["CENTRAL", "NORTH", "NORTH_EAST", "EAST", "WEST"],
    availabilitySlots: [],
    origin: null,
  };
  const view = renderBar();
  expect(screen.getByText("All Singapore")).toBeTruthy();
  expect(screen.getByText("Any time")).toBeTruthy();
  expect(screen.getByText("No starting address")).toBeTruthy();
  expect(screen.queryByText(/Up to/)).toBeNull();
  env.preferences!.saved = null;
  view.rerender(
    <MemoryRouter>
      <SearchProfileBar />
    </MemoryRouter>,
  );
  expect(
    screen.getByText("Primary Two's search preferences need to be set up."),
  ).toBeTruthy();
  expect(screen.getByRole("link", { name: "Set preferences" })).toBeTruthy();
});
it("still lets the child be switched outside the preference provider", () => {
  env.preferences = null;
  renderBar();
  expect(screen.getByLabelText("Selected child")).toBeTruthy();
  expect(screen.getByText("Mathematics")).toBeTruthy();
});
it("blocks switching child while preference edits are unsaved", () => {
  env.preferences!.dirty = true;
  render(
    <MemoryRouter>
      <ChildSwitcher label="Editing for" />
    </MemoryRouter>,
  );
  const select = screen.getByLabelText("Selected child") as HTMLSelectElement;
  expect(select.disabled).toBe(true);
  expect(
    screen.getByText("Save or cancel your changes to switch child."),
  ).toBeTruthy();
});
it("offers adding and managing children from the child dropdown", () => {
  render(
    <MemoryRouter initialEntries={["/results"]}>
      <Routes>
        <Route path="/results" element={<SearchProfileBar />} />
        <Route path="/children" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
  const select = screen.getByLabelText("Selected child") as HTMLSelectElement;
  expect([...select.options].map((o) => o.textContent)).toEqual([
    "Primary Two · P2",
    "Sec Three · S3",
    "──────────",
    "＋ Add a child",
    "Manage children",
  ]);
  fireEvent.change(select, { target: { value: "__add-child__" } });
  expect(screen.getByTestId("where").textContent).toBe("/children?add=1");
  expect(env.select).not.toHaveBeenCalled();
});
function Where() {
  const location = useLocation();
  return (
    <p data-testid="where">
      {location.pathname}
      {location.search}
    </p>
  );
}
