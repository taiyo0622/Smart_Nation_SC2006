// These tests exercise preference/matching state; shortlist actions have their own integration suite.
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { ApiError } from "../src/api";
import {
  PreferenceProvider,
  usePreferences,
} from "../src/contexts/PreferenceContext";
import { ResultsPage } from "../src/pages/ResultsPage";
import { matchingFixture } from "../dev-preview/matching.fixture";
import type { ChildProfile } from "../../src/domain/types";

const environment = vi.hoisted(() => ({
  account: { account_id: "synthetic-parent", role: "PARENT", status: "ACTIVE" },
  selected: null as ChildProfile | null,
  point: { latitude: 1.35, longitude: 103.82 },
  api: { request: vi.fn() },
}));
vi.mock("../src/components/ShortlistToggle", () => ({
  ShortlistToggle: () => null,
  ShortlistStatus: () => null,
}));
vi.mock("../src/contexts/AuthContext", () => ({ useAuth: () => environment }));
vi.mock("../src/contexts/ChildContext", () => ({
  useChildren: () => environment,
}));
vi.mock("../src/contexts/DiscoveryContext", () => ({
  useDiscovery: () => environment,
}));
let response: ReturnType<typeof matchingFixture>;
let loadError: ApiError | null;
let matchError: ApiError | null;
let state: ReturnType<typeof usePreferences>;
function Probe() {
  state = usePreferences();
  return null;
}
function Tree() {
  return (
    <MemoryRouter>
      <PreferenceProvider>
        <Probe />
        <ResultsPage />
      </PreferenceProvider>
    </MemoryRouter>
  );
}
const matches = () => screen.getByRole("region", { name: "Matches (1)" });
const nonMatches = () =>
  screen.getByRole("region", { name: "Non-matches (1)" });
beforeEach(() => {
  response = matchingFixture();
  environment.selected = response.child;
  loadError = null;
  matchError = null;
  environment.api.request
    .mockReset()
    .mockImplementation(async (path: string, options?: RequestInit) => {
      if (path.endsWith("/preferences") && !options?.method) {
        if (loadError) throw loadError;
        return response.preferences;
      }
      if (path.endsWith("/matches")) {
        if (matchError) throw matchError;
        return response;
      }
      if (options?.method === "PUT") return response.preferences;
      throw new Error(`Unexpected synthetic request: ${path}`);
    });
});
afterEach(cleanup);

describe("T02 matching presentation (synthetic API)", () => {
  it("separates sections, preserving the supplied reason and counts", async () => {
    render(<Tree />);
    await screen.findByText("Synthetic learning studio");
    expect(
      within(matches()).getByText("Synthetic learning studio"),
    ).toBeTruthy();
    expect(
      within(matches()).queryByText("Synthetic unavailable candidate"),
    ).toBeNull();
    expect(
      within(nonMatches()).getByText("No lesson fits an available time slot"),
    ).toBeTruthy();
    expect(
      within(nonMatches()).queryByText("Synthetic learning studio"),
    ).toBeNull();
  });
  it("shows the selected lesson, matched slot, price, rating, region and approval", async () => {
    render(<Tree />);
    await screen.findByText("Synthetic learning studio");
    const card = within(matches());
    for (const text of [
      "P4 · Mathematics · Group tuition · Tuesday 4:00 PM–5:00 PM",
      "Tuesday 3:00 PM–6:00 PM",
      "S$40/hour",
      "Central",
      "4.2/5",
      "Approved centre — registration reviewed",
      "Fee notes: Synthetic fee note.",
    ])
      expect(card.getByText(text)).toBeTruthy();
  });
  it("shows exact origin, mode, provider time, buffer and effective time", async () => {
    render(<Tree />);
    await screen.findByText("Synthetic learning studio");
    const card = within(matches());
    for (const text of [
      "Bus",
      "Synthetic exact origin (1.33, 103.85)",
      "22.5 min",
      "10 min",
      "32.5 min including buffer",
    ])
      expect(card.getByText(text)).toBeTruthy();
    expect(card.getByText(/20 Oct 2026/).textContent).toMatch(/4:00 pm/i);
  });
  it("explains results from the saved snapshot after unsaved draft changes", async () => {
    render(<Tree />);
    await screen.findByText("Synthetic learning studio");
    act(() =>
      state.setDraft({
        ...state.draft,
        subject: "ENGLISH",
        budget: 999,
        origin: null,
      }),
    );
    const summary = within(
      screen.getByRole("region", { name: "Saved constraints used" }),
    );
    for (const text of [
      "Mathematics",
      "S$50/hour",
      "Travel Time → Fee",
      "Synthetic exact origin (1.33, 103.85)",
    ])
      expect(summary.getByText(text)).toBeTruthy();
    expect(summary.queryByText("English")).toBeNull();
  });
  it("keeps zero values distinct from missing values and labels candidate ranking fees", async () => {
    Object.assign(response.matches[0]!, {
      fee: 0,
      rating: 0,
      effectiveMinutes: 0,
    });
    Object.assign(response.matches[0]!.travel!, {
      providerMinutes: 0,
      bufferMinutes: 0,
      effectiveMinutes: 0,
    });
    render(<Tree />);
    await screen.findByText("Synthetic learning studio");
    const card = within(matches());
    for (const text of ["S$0/hour", "0/5", "0 min including buffer"])
      expect(card.getByText(text)).toBeTruthy();
    expect(card.getAllByText("0 min")).toHaveLength(2);
    const missing = within(nonMatches());
    for (const text of [
      "No selected lesson supplied",
      "No matched availability supplied",
      "Fee unavailable",
      "Rating unavailable",
      "Region unavailable",
      "Candidate fee for ranking",
      "Not approved on this platform",
    ])
      expect(missing.getByText(text)).toBeTruthy();
  });
  it("marks no-origin travel as not applied and retains explicit monthly units", async () => {
    Object.assign(response.preferences, {
      origin_address: null,
      origin_latitude: null,
      origin_longitude: null,
      budget_unit: "MONTHLY",
      ranking_priorities: ["MONTHLY_FEE"],
    });
    Object.assign(response.matches[0]!, {
      travel: null,
      effectiveMinutes: null,
      feeUnit: "MONTHLY",
      fee: null,
      monthlyFee: 160,
    });
    render(<Tree />);
    await screen.findByText("Synthetic learning studio");
    expect(
      within(matches()).getByText("Not applied — no origin saved"),
    ).toBeTruthy();
    expect(within(matches()).getByText("S$160/month")).toBeTruthy();
    expect(screen.getByText("S$50/month")).toBeTruthy();
    expect(within(matches()).queryByText("Provider estimate")).toBeNull();
  });
  it("shows supplied routing unavailability without inventing zero times", async () => {
    const entry = response.matches.pop()!;
    Object.assign(entry, {
      matches: false,
      effectiveMinutes: null,
      failure: {
        category: "TRAVEL_TIME_UNAVAILABLE",
        message: "Primary-mode journey information is unavailable",
      },
    });
    Object.assign(entry.travel!, {
      available: false,
      status: "UNSUPPORTED_TIMING",
      reason: "ARRIVAL_TIMING_UNSUPPORTED",
      providerMinutes: null,
      effectiveMinutes: null,
    });
    response.nonMatches = [entry];
    response.counts = { matches: 0, nonMatches: 1 };
    response.suggestion =
      "Try changing time slots, preferred regions or budget";
    render(<Tree />);
    await screen.findByText("Synthetic learning studio");
    expect(
      screen.getByText(
        "Unavailable: Unsupported Timing (Arrival Timing Unsupported)",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText("Primary-mode journey information is unavailable"),
    ).toBeTruthy();
    expect(screen.getByText(/Try changing time slots/)).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Change preferences" })
        .getAttribute("href"),
    ).toBe("/preferences");
    expect(screen.queryByText("0 min including buffer")).toBeNull();
  });
  it("shows supplied minutes-over-limit text unchanged", async () => {
    response.nonMatches[0]!.failure = {
      category: "TRAVEL_TIME_EXCEEDED",
      message: "Journey exceeds the limit by 3 minutes",
      minutesOver: 3,
    };
    render(<Tree />);
    expect(
      await screen.findByText("Journey exceeds the limit by 3 minutes"),
    ).toBeTruthy();
  });
  it("shows empty sections, server guidance and Places warning with saved context", async () => {
    response.matches = [];
    response.nonMatches = [];
    response.counts = { matches: 0, nonMatches: 0 };
    response.providerState = "UNAVAILABLE";
    response.suggestion = "Synthetic server guidance";
    render(<Tree />);
    expect(await screen.findByText("No candidates nearby")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Matches (0)" })).toBeTruthy();
    expect(
      screen.getByRole("region", { name: "Non-matches (0)" }),
    ).toBeTruthy();
    expect(screen.getByText(/Synthetic server guidance/)).toBeTruthy();
    expect(
      screen.getByText(/Live Places information is unavailable/),
    ).toBeTruthy();
    expect(screen.getByText("S$50/hour")).toBeTruthy();
  });
  it("links missing preferences to setup without matching and recovers on save", async () => {
    loadError = new ApiError(
      409,
      "PREFERENCES_REQUIRED",
      "Save preferences first",
    );
    render(<Tree />);
    expect(
      await screen.findByRole("link", { name: "Set up preferences" }),
    ).toBeTruthy();
    expect(
      environment.api.request.mock.calls.some(([path]) =>
        path.endsWith("/matches"),
      ),
    ).toBe(false);
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    loadError = null;
    await act(async () => {
      await state.save();
    });
    expect(await screen.findByText("Synthetic learning studio")).toBeTruthy();
    expect(state.preferenceAction).toBeNull();
  });
  it("links invalid matching preferences to correction and recovers after saving", async () => {
    matchError = new ApiError(
      409,
      "PREFERENCES_INVALID",
      "Update preferences for this child",
    );
    render(<Tree />);
    expect(
      await screen.findByRole("link", { name: "Review preferences" }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    matchError = null;
    act(() => state.setDraft({ ...state.draft, budget: 60 }));
    await act(async () => {
      await state.save();
    });
    expect(await screen.findByText("Synthetic learning studio")).toBeTruthy();
  });
  it("links to child selection without loading or matching", async () => {
    environment.selected = null;
    render(<Tree />);
    expect(
      screen
        .getByRole("link", { name: "Add or select a child" })
        .getAttribute("href"),
    ).toBe("/children");
    expect(environment.api.request).not.toHaveBeenCalled();
  });
  it("shows loading and retries a failed matching request", async () => {
    matchError = new ApiError(
      503,
      "MATCHING_UNAVAILABLE",
      "Synthetic matching failure",
    );
    render(<Tree />);
    expect(screen.getByText("Finding matches…")).toBeTruthy();
    await screen.findByText("Synthetic matching failure");
    matchError = null;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText("Synthetic learning studio");
    await waitFor(() =>
      expect(screen.queryByText("Synthetic matching failure")).toBeNull(),
    );
  });
});
