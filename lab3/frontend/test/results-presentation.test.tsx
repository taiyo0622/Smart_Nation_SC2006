// These tests exercise preference/matching state; shortlist actions have their own integration suite.
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { ApiError } from "../src/api";
import {
  PreferenceProvider,
  usePreferences,
} from "../src/contexts/PreferenceContext";
import { SearchProfileBar } from "../src/components/SearchProfileBar";
import { ResultsPage } from "../src/pages/ResultsPage";
import { slot } from "../src/components/ResultCard";
import { matchingFixture } from "../dev-preview/matching.fixture";
import type { ChildProfile } from "../../src/domain/types";

const environment = vi.hoisted(() => ({
  account: { account_id: "synthetic-parent", role: "PARENT", status: "ACTIVE" },
  selected: null as ChildProfile | null,
  point: { latitude: 1.35, longitude: 103.82 },
  api: { request: vi.fn() },
}));
vi.mock("../src/components/LessonSaveButton", () => ({
  LessonShortlistStatus: () => null,
  LessonSaveButton: () => null,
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
        <SearchProfileBar />
        <ResultsPage />
      </PreferenceProvider>
    </MemoryRouter>
  );
}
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

describe("Compact Parent matching results", () => {
  it("shows matches only while retaining rejected candidates in context", async () => {
    render(<Tree />);
    await screen.findByText("Synthetic learning studio");
    expect(screen.queryByText("Synthetic unavailable candidate")).toBeNull();
    expect(screen.queryByRole("region", { name: /Non-matches/ })).toBeNull();
    expect(state.result?.nonMatches).toHaveLength(1);
  });
  it("shows a leave-by time, rounded route duration and the essential lesson information", async () => {
    response.matches[0]!.travel!.leaveBy = "2026-10-26T07:33:00Z";
    response.matches[0]!.travel!.providerMinutes = 15.4833333333;
    render(<Tree />);
    await screen.findByText("Synthetic learning studio");
    expect(screen.getByText("16 min")).toBeTruthy();
    expect(screen.getAllByText("Leave by")).toHaveLength(1);
    expect(screen.getByText("3:33 PM")).toBeTruthy();
    expect(screen.queryByText("Estimated arrival")).toBeNull();
    expect(screen.getByText("S$40/hour")).toBeTruthy();
    expect(screen.getByText(/Tuesday 4:00 PM–5:00 PM/)).toBeTruthy();
    for (const text of [
      "Platform approval",
      "Planning basis",
      "Primary-mode journey",
      "Buffer",
      "Effective journey",
      "Provider estimate",
      "Lesson arrival (Singapore)",
      "Matched availability",
    ])
      expect(screen.queryByText(text)).toBeNull();
    expect(
      screen.getByText(/approximate planning estimates for normal conditions/),
    ).toBeTruthy();
  });
  it("builds an explicit-origin Google directions link without fetching Google", async () => {
    render(<Tree />);
    await screen.findByText("Synthetic learning studio");
    const link = screen.getByRole("link", { name: "Check in Google Maps ↗" });
    const url = new URL(link.getAttribute("href")!);
    expect(url.origin).toBe("https://www.google.com");
    expect(url.searchParams.get("origin")).toBe("1.33,103.85");
    expect(url.searchParams.get("destination")).toBe("1.34,103.85");
    expect(url.searchParams.get("travelmode")).toBe("transit");
    expect(link.getAttribute("rel")).toContain("noreferrer");
    expect(
      environment.api.request.mock.calls.some(([path]) =>
        String(path).includes("google"),
      ),
    ).toBe(false);
  });
  it.each([
    ["CAR", "driving"],
    ["WALKING", "walking"],
  ] as const)(
    "uses the matching %s mode in Google Maps",
    async (mode, expected) => {
      response.matches[0]!.travel!.mode = mode;
      render(<Tree />);
      await screen.findByText("Synthetic learning studio");
      const url = new URL(
        screen
          .getByRole("link", { name: "Check in Google Maps ↗" })
          .getAttribute("href")!,
      );
      expect(url.searchParams.get("travelmode")).toBe(expected);
    },
  );
  it("does not build an implicit device-origin link when no origin is saved", async () => {
    response.preferences.origin_address = null;
    response.preferences.ranking_priorities = ["MONTHLY_FEE"];
    response.matches[0]!.travel = null;
    render(<Tree />);
    await screen.findByText("Synthetic learning studio");
    expect(screen.queryByText("Leave by")).toBeNull();
    expect(
      screen.queryByRole("link", { name: /Check in Google Maps/ }),
    ).toBeNull();
  });
  it("distinguishes zero duration/fee/rating from absent data", async () => {
    response.matches[0]!.travel!.providerMinutes = 0;
    response.matches[0]!.fee = 0;
    response.matches[0]!.rating = 0;
    render(<Tree />);
    await screen.findByText("Synthetic learning studio");
    expect(screen.getByText("0 min")).toBeTruthy();
    expect(screen.getByText("S$0/hour")).toBeTruthy();
    expect(screen.getByText("★ 0/5")).toBeTruthy();
  });
  it("keeps missing travel unavailable without exposing internal diagnostics", async () => {
    response.matches[0]!.travel = null;
    render(<Tree />);
    await screen.findByText("Synthetic learning studio");
    expect(screen.getAllByText("Not available")).toHaveLength(2);
    expect(screen.queryByText("0 min")).toBeNull();
  });
  it("lists lessons they can't reach in time, collapsed, with the reason", async () => {
    const late =
      "Free from 4:30 PM, but the journey takes about 25 min, so they would arrive at 4:55 PM, after the 4:00 PM start.";
    response.nonMatches[0]!.failure = {
      category: "TRAVEL_TIME_EXCEEDED",
      message: late,
      late: true,
    };
    response.nonMatches[0]!.session = response.matches[0]!.session;
    render(<Tree />);
    await screen.findByText("Synthetic learning studio");
    expect(
      screen.getByText("Can't get there in time (1)").closest("details")!.open,
    ).toBe(false);
    expect(screen.getByText("Synthetic unavailable candidate")).toBeTruthy();
    expect(screen.getByText(late)).toBeTruthy();
  });
  it("shows an actionable empty state without rejected cards or counts", async () => {
    response.matches = [];
    response.counts.matches = 0;
    render(<Tree />);
    await screen.findByText("No matching lessons");
    expect(
      screen
        .getByRole("link", { name: "Change preferences" })
        .getAttribute("href"),
    ).toBe("/preferences");
    // Explains the main reason and the real lesson times, without naming rejected centres.
    expect(screen.getByText(/fits the times .* is free\./)).toBeTruthy();
    expect(
      screen.getByText(/lessons for P4 run on Tuesday 4:00 PM–5:00 PM/),
    ).toBeTruthy();
    expect(screen.queryByText("Synthetic unavailable candidate")).toBeNull();
  });
  it("explains saved settings independently from unsaved drafts without duplicated coordinates", async () => {
    response.preferences.origin_address = "Current location (1.33, 103.85)";
    response.preferences.budget = null;
    // A saved origin requires a lesson time with a departure, so keep the fixture's slot.
    render(<Tree />);
    await screen.findByText("Synthetic learning studio");
    act(() => state.setDraft({ ...state.draft, budget: 100 }));
    // The search bar above Results is the one place these settings are shown.
    const chips = screen.getByRole("list", {
      name: /search preferences in use/,
    });
    expect(chips.textContent).not.toContain("Up to");
    expect(chips.textContent).toContain("From Current location");
    expect(chips.textContent).not.toContain("1.33");
    // Free time is shown in short form, e.g. "Tue 3:00 PM–6:00 PM".
    expect(chips.textContent).toContain(
      slot(response.preferences.slots[0]!).replace(/^(\w{3})\w*/, "$1"),
    );
    expect(screen.queryByText(/S\$100/)).toBeNull();
    expect(screen.queryByText("Saved search settings")).toBeNull();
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
      screen.getByRole("link", { name: "Add your child" }).getAttribute("href"),
    ).toBe("/children");
    // A short guide shows where the parent is in setup.
    expect(
      screen.getByRole("listitem", { current: "step" }).textContent,
    ).toMatch(/^Add your child/);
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
