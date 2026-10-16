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
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ApiError } from "../src/api";
import {
  PreferenceProvider,
  usePreferences,
} from "../src/contexts/PreferenceContext";
import { PreferencesPage } from "../src/pages/PreferencesPage";
import { ResultsPage } from "../src/pages/ResultsPage";
import { matchingFixture } from "../dev-preview/matching.fixture";

const environment = vi.hoisted(() => ({
  account: { account_id: "synthetic-parent", role: "PARENT", status: "ACTIVE" },
  selected: {
    child_id: "synthetic-child",
    name: "Synthetic child",
    level: "P4",
    subjects: ["MATHEMATICS"],
  },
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
let state: ReturnType<typeof usePreferences>;
let response: ReturnType<typeof matchingFixture>;
let loadError: ApiError | null, saveError: ApiError | null;
const geolocationDescriptor = Object.getOwnPropertyDescriptor(
  navigator,
  "geolocation",
);
function Probe() {
  state = usePreferences();
  return null;
}
function Tree({ route = "/preferences" }: { route?: string }) {
  return (
    <MemoryRouter initialEntries={["/results", route]}>
      <PreferenceProvider>
        <Probe />
        <Routes>
          <Route path="/preferences" element={<PreferencesPage />} />
          <Route path="/results" element={<ResultsPage />} />
        </Routes>
      </PreferenceProvider>
    </MemoryRouter>
  );
}
const writes = () =>
  environment.api.request.mock.calls.filter(([, options]) => options?.method);
beforeEach(() => {
  response = matchingFixture();
  loadError = null;
  saveError = null;
  environment.selected = { ...response.child, subjects: ["MATHEMATICS"] };
  environment.api.request
    .mockReset()
    .mockImplementation(async (path: string, options?: RequestInit) => {
      if (path.endsWith("/preferences") && !options?.method) {
        if (loadError) throw loadError;
        return structuredClone(response.preferences);
      }
      if (path.endsWith("/preferences") && options?.method === "PUT") {
        if (saveError) throw saveError;
        const value = JSON.parse(options.body as string);
        response.preferences = {
          ...response.preferences,
          subject: value.subject,
          budget: value.budget,
          slots: value.availabilitySlots.map(
            (s: { day: string; startTime: string; endTime: string }) => ({
              day: s.day,
              start_time: s.startTime + ":00",
              end_time: s.endTime + ":00",
            }),
          ),
        };
        return structuredClone(response.preferences);
      }
      if (path.endsWith("/matches")) return structuredClone(response);
      if (path.startsWith("/maps/search"))
        return {
          results: [
            {
              address: "Synthetic address A",
              latitude: 1.33,
              longitude: 103.85,
              postalCode: null,
            },
          ],
        };
      throw new Error(`Unexpected synthetic request ${path}`);
    });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  if (geolocationDescriptor)
    Object.defineProperty(navigator, "geolocation", geolocationDescriptor);
  else Reflect.deleteProperty(navigator, "geolocation");
});
async function loaded() {
  await waitFor(() => expect(state.loaded && !state.busy).toBe(true));
}

describe("Reviewed preference correctness and optional origins", () => {
  it("clears origin through the visible control and persists only on Save", async () => {
    render(<Tree />);
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Clear origin" }));
    expect(state.draft.origin).toBeNull();
    expect(state.originQuery).toBe("");
    expect(state.draft.rankingPriorities).not.toContain("TRAVEL_TIME");
    expect(writes()).toHaveLength(0);
    expect(screen.queryByText(/Selected origin:/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(JSON.parse(writes()[0]![1].body as string)).toMatchObject({
      origin: null,
      rankingPriorities: ["MONTHLY_FEE"],
    });
  });
  it("warns about unsaved availability when viewing saved results", async () => {
    render(<Tree route="/results" />);
    await screen.findByText("Synthetic learning studio");
    act(() =>
      state.setDraft({
        ...state.draft,
        availabilitySlots: [
          { day: "MONDAY", startTime: "00:00", endTime: "23:59" },
        ],
      }),
    );
    expect(
      screen.getByText(/You have unsaved preference changes/),
    ).toBeTruthy();
    expect(
      screen.getByText(/P4 · Mathematics · Group tuition · Tuesday/),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", {
        name: "Refresh saved-preference results",
      }),
    ).toBeNull();
  });
  it("submits the selected Tuesday slot through Save & find and replaces Monday results", async () => {
    response.preferences.slots[0]!.day = "MONDAY";
    response.matches[0]!.session!.day = "MONDAY";
    response.matches[0]!.availability!.day = "MONDAY";
    render(<Tree />);
    await loaded();
    await act(async () => {
      await state.ensureMatches();
    });
    fireEvent.change(screen.getByLabelText("Day"), {
      target: { value: "TUESDAY" },
    });
    // Fixture response for the known backend Tuesday-only non-match outcome.
    response.nonMatches = [
      {
        ...response.matches[0]!,
        matches: false,
        session: null,
        availability: null,
        travel: null,
        effectiveMinutes: null,
        failure: {
          category: "TIME_SLOT_UNAVAILABLE",
          message: "No lesson fits an available time slot",
        },
      },
    ];
    response.matches = [];
    response.counts = { matches: 0, nonMatches: 1 };
    fireEvent.click(
      screen.getByRole("button", { name: "Save & find matches →" }),
    );
    await screen.findByRole("region", { name: "Non-matches (1)" });
    expect(screen.getByRole("region", { name: "Matches (0)" })).toBeTruthy();
    expect(JSON.parse(writes()[0]![1].body).availabilitySlots[0].day).toBe(
      "TUESDAY",
    );
    expect(screen.queryByText(/You have unsaved/)).toBeNull();
    expect(
      environment.api.request.mock.calls.filter(([p]) =>
        p.endsWith("/matches"),
      ),
    ).toHaveLength(2);
  });
  it("offers an in-page retry after initial preference-load failure", async () => {
    loadError = new ApiError(503, "LOAD_FAILED", "Synthetic temporary outage");
    render(<Tree />);
    await screen.findByText("Synthetic temporary outage");
    loadError = null;
    fireEvent.click(
      screen.getByRole("button", { name: "Retry loading preferences" }),
    );
    await loaded();
    expect((screen.getByLabelText("Day") as HTMLSelectElement).value).toBe(
      "TUESDAY",
    );
    expect(screen.queryByText("Synthetic temporary outage")).toBeNull();
  });
  it("allows correction after an invalid preference-load response", async () => {
    loadError = new ApiError(
      409,
      "PREFERENCES_INVALID",
      "Update preferences for this child",
    );
    render(<Tree />);
    await loaded();
    expect(
      (
        screen
          .getByLabelText("Day")
          .closest("fieldset.preference-form") as HTMLFieldSetElement
      ).disabled,
    ).toBe(false);
    loadError = null;
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]![1].method).toBe("PUT");
  });
  it("repairs invalid saved subjects through a real aggregate PUT", async () => {
    response.preferences.subject = "SCIENCE";
    render(<Tree />);
    await loaded();
    expect(state.draft.subject).toBe("MATHEMATICS");
    expect(state.dirty).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    await screen.findByText("Preferences saved.");
    expect(writes()[0]![1].method).toBe("PUT");
    expect(JSON.parse(writes()[0]![1].body).subject).toBe("MATHEMATICS");
  });
  it("shows adjacent aggregate errors, blocks save and removes corrected warnings", async () => {
    render(<Tree />);
    await loaded();
    act(() => state.setDraft({ ...state.draft, preferredRegions: [] }));
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    await screen.findByText("Check the highlighted preference fields.");
    expect(state.fieldErrors.preferredRegions).toBeTruthy();
    expect(writes()).toHaveLength(0);
    expect(
      document.getElementById("preference-error-preferredRegions"),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: /^Central$/ }));
    expect(
      document.getElementById("preference-error-preferredRegions"),
    ).toBeNull();
    expect(
      screen.queryByText("Check the highlighted preference fields."),
    ).toBeNull();
  });
  it("retains typed server field errors next to the affected input and clears them on correction", async () => {
    render(<Tree />);
    await loaded();
    saveError = new ApiError(400, "VALIDATION_FAILED", "Synthetic rejection", [
      { path: "budget", message: "Synthetic budget correction" },
    ]);
    fireEvent.change(screen.getByLabelText("Maximum hourly fee · SGD/hour"), {
      target: { value: "55" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    await screen.findByText("Synthetic budget correction");
    expect(
      screen
        .getByLabelText("Maximum hourly fee · SGD/hour")
        .getAttribute("aria-invalid"),
    ).toBe("true");
    fireEvent.change(screen.getByLabelText("Maximum hourly fee · SGD/hour"), {
      target: { value: "60" },
    });
    expect(screen.queryByText("Synthetic budget correction")).toBeNull();
  });
  it("clears old address candidates when origin text changes without altering the selected origin", async () => {
    render(<Tree />);
    await loaded();
    const old = state.draft.origin;
    fireEvent.change(screen.getByLabelText("Travel origin · optional"), {
      target: { value: "Address A" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Find origin with OneMap" }),
    );
    await screen.findByText("Synthetic address A");
    fireEvent.change(screen.getByLabelText("Travel origin · optional"), {
      target: { value: "Address B" },
    });
    expect(screen.queryByText("Synthetic address A")).toBeNull();
    expect(state.draft.origin).toEqual(old);
  });
  it("requests device location only on explicit origin action and fills only the draft", async () => {
    let success!: PositionCallback;
    const getCurrentPosition = vi.fn((callback: PositionCallback) => {
      success = callback;
    });
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition },
    });
    render(<Tree />);
    await loaded();
    expect(getCurrentPosition).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Use current location as origin" }),
    );
    act(() =>
      success({
        coords: { latitude: 1.448195, longitude: 103.819502 },
      } as GeolocationPosition),
    );
    expect(state.draft.origin?.latitude).toBe(1.448195);
    expect(state.draft.origin?.address).toContain("Current location");
    expect(writes()).toHaveLength(0);
  });
  it("preserves origin on denied/out-of-Singapore location and ignores superseded child callbacks", async () => {
    let success!: PositionCallback, failure!: PositionErrorCallback;
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (a: PositionCallback, b: PositionErrorCallback) => {
          success = a;
          failure = b;
        },
      },
    });
    const view = render(<Tree />);
    await loaded();
    const old = state.draft.origin;
    fireEvent.click(
      screen.getByRole("button", { name: "Use current location as origin" }),
    );
    act(() => failure({ code: 1 } as GeolocationPositionError));
    expect(state.draft.origin).toEqual(old);
    expect(state.error).toMatch(/permission denied/);
    fireEvent.click(
      screen.getByRole("button", { name: "Use current location as origin" }),
    );
    act(() =>
      success({
        coords: { latitude: 40, longitude: 100 },
      } as GeolocationPosition),
    );
    expect(state.draft.origin).toEqual(old);
    expect(state.error).toBe("Choose an origin in Singapore.");
    fireEvent.click(
      screen.getByRole("button", { name: "Use current location as origin" }),
    );
    const late = success;
    environment.selected = { ...environment.selected, child_id: "child-two" };
    view.rerender(<Tree />);
    await loaded();
    act(() =>
      late({
        coords: { latitude: 1.44, longitude: 103.8 },
      } as GeolocationPosition),
    );
    expect(state.draft.origin).toEqual(old);
    expect(writes()).toHaveLength(0);
  });
  it("discards the draft and query and returns to saved results on Cancel", async () => {
    render(<Tree />);
    await loaded();
    fireEvent.change(screen.getByLabelText("Day"), {
      target: { value: "MONDAY" },
    });
    fireEvent.change(screen.getByLabelText("Travel origin · optional"), {
      target: { value: "unsaved query" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await screen.findByText("Synthetic learning studio");
    expect(state.draft.availabilitySlots[0]!.day).toBe("TUESDAY");
    expect(state.originQuery).toBe("Synthetic exact origin");
    expect(state.dirty).toBe(false);
    expect(writes()).toHaveLength(0);
  });
});
