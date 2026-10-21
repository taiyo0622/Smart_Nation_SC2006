import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { PreferenceProvider } from "../src/contexts/PreferenceContext";
import { LessonShortlistProvider } from "../src/contexts/LessonShortlistContext";
import { ResultsPage } from "../src/pages/ResultsPage";
import { matchingFixture } from "../dev-preview/matching.fixture";

const env = vi.hoisted(() => ({
  account: { account_id: "synthetic-parent", role: "PARENT", status: "ACTIVE" },
  selected: {
    child_id: "synthetic-child",
    name: "Synthetic child",
    level: "P4",
    subjects: ["MATHEMATICS"],
  },
  api: { request: vi.fn() },
}));
vi.mock("../src/contexts/AuthContext", () => ({ useAuth: () => env }));
vi.mock("../src/contexts/ChildContext", () => ({ useChildren: () => env }));
let failShortlist = false;
beforeEach(() => {
  failShortlist = false;
  const fixture = matchingFixture();
  env.selected = { ...fixture.child, subjects: ["MATHEMATICS"] };
  env.api.request.mockReset().mockImplementation(async (path: string) => {
    if (path === "/shortlist/lessons") {
      if (failShortlist)
        throw new Error("Saved lessons temporarily unavailable");
      return { entries: [] };
    }
    if (path === "/children") return [env.selected];
    if (path.endsWith("/preferences")) return fixture.preferences;
    if (path.endsWith("/matches")) return fixture;
    throw new Error(`Unexpected request: ${path}`);
  });
});
afterEach(cleanup);
function mount() {
  // Same preference/shortlist providers as main.tsx; no legacy provider or mocked status.
  return render(
    <MemoryRouter>
      <PreferenceProvider>
        <LessonShortlistProvider>
          <ResultsPage />
        </LessonShortlistProvider>
      </PreferenceProvider>
    </MemoryRouter>,
  );
}
it("renders Parent results using only the production lesson-shortlist provider", async () => {
  mount();
  await screen.findByText("Synthetic learning studio");
  expect(
    screen.getByRole("heading", { name: "Matching results" }),
  ).toBeTruthy();
  expect(
    env.api.request.mock.calls.some(([path]) => path === "/shortlist/lessons"),
  ).toBe(true);
  expect(
    env.api.request.mock.calls.some(([path]) => path === "/shortlist"),
  ).toBe(false);
});
it("shows and recovers lesson-shortlist loading errors without crashing Results", async () => {
  failShortlist = true;
  mount();
  await screen.findByText("Saved lessons temporarily unavailable");
  await screen.findByText("Synthetic learning studio");
  failShortlist = false;
  fireEvent.click(screen.getByRole("button", { name: "Retry saved lessons" }));
  await waitFor(() =>
    expect(
      screen.queryByText("Saved lessons temporarily unavailable"),
    ).toBeNull(),
  );
});
