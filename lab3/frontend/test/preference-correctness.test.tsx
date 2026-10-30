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
vi.mock("../src/components/LessonSaveButton", () => ({
  LessonShortlistStatus: () => null,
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
  environment.api.request.mock.calls.filter(
    ([path, options]) => options?.method && path !== "/maps/reverse",
  );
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
            (s: {
              day: string;
              startTime: string;
              endTime: string;
              departureTime?: string | null;
            }) => ({
              day: s.day,
              start_time: s.startTime + ":00",
              end_time: s.endTime + ":00",
              departure_time: s.departureTime ? s.departureTime + ":00" : null,
            }),
          ),
        };
        return structuredClone(response.preferences);
      }
      if (path.endsWith("/matches")) return structuredClone(response);
      if (path === "/maps/reverse")
        return { address: "Synthetic nearby building" };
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
  it("restores saved departure, validates edits dynamically and saves/clears through the aggregate", async () => {
    response.preferences.slots[0]!.departure_time = "14:15:00";
    render(<Tree />);
    await loaded();
    const field = screen.getAllByLabelText(/^Leave at/)[0]!;
    expect((field as HTMLInputElement).value).toBe("14:15");
    fireEvent.change(field, { target: { value: "23:59" } });
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    expect(
      await screen.findByText(
        "Departure must be before the lesson availability window ends",
      ),
    ).toBeTruthy();
    expect(writes()).toHaveLength(0);
    fireEvent.change(field, { target: { value: "13:30" } });
    expect(
      screen.queryByText(
        "Departure must be before the lesson availability window ends",
      ),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]![1].method).toBe("PUT");
    expect(
      JSON.parse(writes()[0]![1].body).availabilitySlots[0].departureTime,
    ).toBe("13:30");
    // While an origin is saved, a blank departure blocks Save instead of searching.
    fireEvent.change(field, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    expect(
      await screen.findByText(
        "Add when they can leave. This is required while travel is on.",
      ),
    ).toBeTruthy();
    expect(writes()).toHaveLength(1);
    // Clearing the origin makes departure optional again, so the blank value saves.
    fireEvent.click(screen.getByRole("button", { name: "Clear origin" }));
    expect(
      screen.queryByText(
        "Add when they can leave. This is required while travel is on.",
      ),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(
      JSON.parse(writes()[1]![1].body).availabilitySlots[0].departureTime,
    ).toBeNull();
  });
  it("blocks saving and searching with an origin but no weekly time", async () => {
    render(<Tree />);
    await loaded();
    act(() => state.setDraft({ ...state.draft, availabilitySlots: [] }));
    // The save bar says Save is blocked before anyone clicks it.
    expect(screen.getByText("1 thing to fix before you can save")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Save & find matches →" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    expect(
      await screen.findByText(
        "To check travel, add a lesson time and when they can leave (below), or clear the address.",
      ),
    ).toBeTruthy();
    expect(writes()).toHaveLength(0);
    // The travel step offers the fix in place; adding a time asks for its departure.
    fireEvent.click(screen.getByRole("button", { name: "Add a lesson time" }));
    expect(state.draft.availabilitySlots).toHaveLength(1);
    expect(screen.getAllByLabelText(/^Leave at/)).toHaveLength(1);
    fireEvent.change(screen.getAllByLabelText(/^Leave at/)[0]!, {
      target: { value: "15:00" },
    });
    expect(screen.queryByText(/before you can save/)).toBeNull();
    expect(
      screen
        .getByRole("button", { name: "Save preferences" })
        .getAttribute("aria-disabled"),
    ).toBe("false");
  });
  it("orders sorting with move buttons and does not offer Rating", async () => {
    render(<Tree />);
    await loaded();
    act(() =>
      state.setDraft({
        ...state.draft,
        rankingPriorities: ["TRAVEL_TIME", "MONTHLY_FEE"],
      }),
    );
    expect(screen.queryByRole("button", { name: /Rating/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Move Fee up" }));
    expect(state.draft.rankingPriorities).toEqual([
      "MONTHLY_FEE",
      "TRAVEL_TIME",
    ]);
    expect(
      (screen.getByRole("button", { name: "Move Fee up" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Remove Travel time" }));
    expect(state.draft.rankingPriorities).toEqual(["MONTHLY_FEE"]);
    // The last remaining choice cannot be removed.
    expect(
      (screen.getByRole("button", { name: "Remove Fee" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Travel time" }));
    expect(state.draft.rankingPriorities).toEqual([
      "MONTHLY_FEE",
      "TRAVEL_TIME",
    ]);
  });
  it("retains a departure draft after failed save and restores the saved time on discard", async () => {
    response.preferences.slots[0]!.departure_time = "14:15:00";
    render(<Tree />);
    await loaded();
    fireEvent.change(screen.getAllByLabelText(/^Leave at/)[0]!, {
      target: { value: "13:30" },
    });
    saveError = new ApiError(503, "SAVE_FAILED", "Save failed");
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    await screen.findByText("Save failed");
    expect(state.draft.availabilitySlots[0]!.departureTime).toBe("13:30");
    act(() => state.discard());
    expect(state.draft.availabilitySlots[0]!.departureTime).toBe("14:15");
    expect(writes()).toHaveLength(1);
  });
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
    expect(screen.getByText(/Tuesday 4:00 PM–5:00 PM/)).toBeTruthy();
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
    await screen.findByText("No matching lessons");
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
          .getByRole("button", { name: "Save preferences" })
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
    fireEvent.change(screen.getByLabelText("Starting address"), {
      target: { value: "Address A" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Find origin with OneMap" }),
    );
    await screen.findByText("Synthetic address A");
    fireEvent.change(screen.getByLabelText("Starting address"), {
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
    await waitFor(() => expect(state.draft.origin?.latitude).toBe(1.448195));
    expect(state.draft.origin?.address).toBe(
      "Current location near Synthetic nearby building",
    );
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
    fireEvent.change(screen.getByLabelText("Starting address"), {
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

describe("Capturing saved travel settings without new routing", () => {
  it("uses saved origin/readiness despite an unsaved draft and never fetches a route to capture", async () => {
    response.preferences.slots[0]!.departure_time = "14:15:00";
    render(<Tree />);
    await loaded();
    const schedule = response.matches[0]!.session!;
    act(() =>
      state.setDraft({
        ...state.draft,
        origin: { ...state.draft.origin!, address: "Unsaved school" },
        availabilitySlots: [
          {
            day: "TUESDAY",
            startTime: "15:00",
            endTime: "18:00",
            departureTime: "13:00",
          },
        ],
      }),
    );
    environment.api.request.mockClear();
    const t = state.captureTravelContext(
      schedule.session_id,
      schedule.centre_id,
      schedule,
    )!;
    expect(t.origin?.address).toBe("Synthetic exact origin");
    expect(t.departureTime).toBe("14:15");
    expect(t.estimate).toBeNull();
    expect(environment.api.request).not.toHaveBeenCalled();
  });
  it("reuses only the matching exact lesson estimate with Singapore readiness and drops expired estimates", async () => {
    response.preferences.slots[0]!.departure_time = "14:15:00";
    response.matches[0]!.travel!.readyAt = "2026-10-27T06:15:00Z";
    response.matches[0]!.travel!.timingBasis = "DEPARTURE_TIMETABLE";
    render(<Tree />);
    await loaded();
    await act(async () => state.ensureMatches(true));
    const schedule = response.matches[0]!.session!;
    environment.api.request.mockClear();
    expect(
      state.captureTravelContext(
        schedule.session_id,
        schedule.centre_id,
        schedule,
      )?.estimate?.providerMinutes,
    ).toBe(22.5);
    expect(
      state.captureTravelContext("different-slot", schedule.centre_id, schedule)
        ?.estimate,
    ).toBeNull();
    expect(
      state.captureTravelContext(schedule.session_id, schedule.centre_id, {
        ...schedule,
        start_time: "17:00:00",
      })?.estimate,
    ).toBeNull();
    expect(environment.api.request).not.toHaveBeenCalled();
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 11 * 60_000);
    expect(
      state.captureTravelContext(
        schedule.session_id,
        schedule.centre_id,
        schedule,
      )?.estimate,
    ).toBeNull();
  });
});

describe("Optional search filters", () => {
  it("saves a subject-only draft and keeps omissions when reloaded", async () => {
    response.preferences.origin_address = null;
    response.preferences.budget = 50;
    response.preferences.ranking_priorities = ["MONTHLY_FEE"];
    response.preferences.slots = [];
    const view = render(<Tree />);
    await loaded();
    fireEvent.click(screen.getByLabelText("Set a limit"));
    expect(state.draft.budget).toBeNull();
    expect(screen.queryByLabelText("Day")).toBeNull();
    expect(screen.queryByLabelText("Maximum hourly fee · SGD/hour")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add time slot" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove time slot 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(JSON.parse(writes()[0]![1].body).budget).toBeNull();
    expect(JSON.parse(writes()[0]![1].body).availabilitySlots).toEqual([]);
    view.unmount();
    render(<Tree />);
    await loaded();
    expect(state.draft.budget).toBeNull();
    expect(state.draft.availabilitySlots).toEqual([]);
  });
  it("keeps a legacy Bus setting unchanged on the server until an explicit save", async () => {
    response.preferences.primary_transport_mode = "BUS";
    render(<Tree />);
    await loaded();
    expect(state.draft.primaryTransportMode).toBe("PUBLIC_TRANSPORT");
    expect(state.dirty).toBe(true);
    expect(writes()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(JSON.parse(writes()[0]![1].body).primaryTransportMode).toBe(
      "PUBLIC_TRANSPORT",
    );
  });
  it("offers combined Public Transport and no separate Bus or comparison controls", async () => {
    render(<Tree />);
    await loaded();
    const select = screen.getByLabelText("How will they travel?");
    expect(
      within(select)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Public Transport (bus + train)", "Car", "Walking"]);
    expect(screen.queryByText(/Comparison modes ·/)).toBeNull();
    expect(screen.queryByLabelText("Buffer · minutes")).toBeNull();
    expect(screen.queryByLabelText("Maximum travel · minutes")).toBeNull();
  });
});

describe("Device origin address recovery", () => {
  function device() {
    let callback!: PositionCallback;
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (fn: PositionCallback) => {
          callback = fn;
        },
      },
    });
    return () =>
      callback({
        coords: { latitude: 1.3, longitude: 103.8 },
      } as GeolocationPosition);
  }
  it("retains exact coordinates under a readable fallback when reverse lookup fails", async () => {
    const locate = device();
    render(<Tree />);
    await loaded();
    environment.api.request.mockRejectedValueOnce(
      new Error("lookup unavailable"),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Use current location as origin" }),
    );
    act(locate);
    await waitFor(() =>
      expect(state.draft.origin?.address).toBe("Current location"),
    );
    expect(state.draft.origin?.latitude).toBe(1.3);
    expect(state.busy).toBe(false);
    expect(writes()).toHaveLength(0);
  });
  it("does not restore an origin removed while its reverse lookup was pending", async () => {
    const locate = device();
    render(<Tree />);
    await loaded();
    let resolve!: (value: { address: string }) => void;
    environment.api.request.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Use current location as origin" }),
    );
    act(locate);
    act(() => state.removeOrigin());
    await act(async () => resolve({ address: "Obsolete nearby address" }));
    expect(state.draft.origin).toBeNull();
    expect(state.originQuery).toBe("");
  });
});

it("reverse-labels existing saved device origins without device access or a preference write", async () => {
  response.preferences.primary_transport_mode = "PUBLIC_TRANSPORT";
  response.preferences.comparison_modes = [
    "PUBLIC_TRANSPORT",
    "CAR",
    "WALKING",
  ];
  response.preferences.origin_address = "Current location (1.33, 103.85)";
  const getCurrentPosition = vi.fn();
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition },
  });
  render(<Tree route="/results" />);
  await screen.findByText("Synthetic learning studio");
  fireEvent.click(screen.getByText("Saved search settings"));
  await screen.findByText("Current location near Synthetic nearby building");
  expect(screen.queryByText("Current location (1.33, 103.85)")).toBeNull();
  expect(getCurrentPosition).not.toHaveBeenCalled();
  expect(writes()).toHaveLength(0);
  expect(state.draft.origin?.address).toBe("Current location (1.33, 103.85)");
  expect(state.result?.preferences.origin_address).toBe(
    "Current location (1.33, 103.85)",
  );
  expect(state.dirty).toBe(false);
});
