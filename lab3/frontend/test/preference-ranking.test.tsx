// These tests exercise preference/matching state; shortlist actions have their own integration suite.
import { StrictMode } from "react";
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
  type PreferenceDraft,
  type MatchingResponse,
} from "../src/contexts/PreferenceContext";
import { ResultsPage } from "../src/pages/ResultsPage";
import type { MatchResult, Preferences } from "../../src/domain/types";

const environment = vi.hoisted(() => ({
  account: { account_id: "parent-one", role: "PARENT", status: "ACTIVE" } as {
    account_id: string;
    role: string;
    status: string;
  } | null,
  selected: {
    child_id: "child-one",
    name: "Synthetic child",
    level: "P4",
    subjects: ["MATHEMATICS"],
  },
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

let state: ReturnType<typeof usePreferences>;
function Probe() {
  state = usePreferences();
  return null;
}
function Tree({ results = false }: { results?: boolean }) {
  return (
    <StrictMode>
      <MemoryRouter>
        <PreferenceProvider>
          <Probe />
          {results && <ResultsPage />}
        </PreferenceProvider>
      </MemoryRouter>
    </StrictMode>
  );
}
const address = {
  address: "Synthetic origin",
  postalCode: "310008",
  latitude: 1.33,
  longitude: 103.85,
};
function preferences(): Preferences {
  return {
    preferences_id: "synthetic-preferences",
    child_id: "child-one",
    subject: "MATHEMATICS",
    budget: 50,
    budget_unit: "HOURLY",
    preferred_regions: ["CENTRAL"],
    slots: [{ day: "TUESDAY", start_time: "16:00:00", end_time: "18:00:00" }],
    origin_address: null,
    origin_latitude: null,
    origin_longitude: null,
    buffer_minutes: null,
    max_travel_minutes: null,
    primary_transport_mode: "PUBLIC_TRANSPORT",
    comparison_modes: ["PUBLIC_TRANSPORT", "CAR", "BUS"],
    ranking_priorities: ["MONTHLY_FEE"],
  };
}
// Minimal synthetic results exercise the presentation contract, never real listings/providers.
const candidate = (id: string, matches: boolean): MatchResult =>
  ({
    centre: { centre_id: id, name: `Centre ${id}` },
    matches,
    failure: matches
      ? null
      : { code: "OVER_BUDGET", message: "Over the saved fee cap" },
    fee: 40,
    feeUnit: "HOURLY",
    monthlyFee: null,
    effectiveMinutes: null,
    session: null,
  }) as unknown as MatchResult;
function results(): MatchingResponse {
  return {
    candidateScope: "SINGAPORE_PUBLIC_CENTRES",
    resultSetId: "synthetic-set",
    child: { ...environment.selected, parent_id: "synthetic-parent" },
    preferences: preferences(),
    suggestion: null,
    matches: [candidate("a", true), candidate("b", true)],
    nonMatches: [candidate("c", false)],
    counts: { matches: 2, nonMatches: 1 },
    providerState: "UNAVAILABLE",
    rankingPriorities: ["MONTHLY_FEE"],
  };
}
let missing: boolean;
let rankFailure: ApiError | null;
beforeEach(() => {
  missing = false;
  rankFailure = null;
  environment.account = {
    account_id: "parent-one",
    role: "PARENT",
    status: "ACTIVE",
  };
  environment.selected = {
    child_id: "child-one",
    name: "Synthetic child",
    level: "P4",
    subjects: ["MATHEMATICS"],
  };
  environment.point = { latitude: 1.35, longitude: 103.82 };
  environment.api.request
    .mockReset()
    .mockImplementation(async (path: string, options?: RequestInit) => {
      if (path.endsWith("/preferences") && !options?.method) {
        if (missing)
          throw new ApiError(
            409,
            "PREFERENCES_REQUIRED",
            "Save preferences first",
          );
        return preferences();
      }
      if (path.endsWith("/preferences") || path.endsWith("/priorities"))
        return {};
      if (path.endsWith("/matches")) return results();
      if (path.endsWith("/matches/rank")) {
        if (rankFailure) throw rankFailure;
        const {
          providerState: _provider,
          child: _child,
          preferences: _preferences,
          ...ordered
        } = results();
        return {
          ...ordered,
          matches: [...ordered.matches].reverse(),
          rankingPriorities: ["MONTHLY_FEE"],
        };
      }
      throw new Error(`Unexpected synthetic request ${path}`);
    });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
async function loaded() {
  await waitFor(() => expect(state.loaded && !state.busy).toBe(true));
}
const calls = () => environment.api.request.mock.calls;
const searches = () => calls().filter(([path]) => path.endsWith("/matches"));
async function changePriorities() {
  act(() =>
    state.setDraft({
      ...state.draft,
      rankingPriorities: ["RATING", "MONTHLY_FEE"],
    } as unknown as PreferenceDraft),
  );
  await act(async () => {
    await state.save();
  });
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("T01 preference and cached ranking cycle (synthetic API)", () => {
  it("uses origin-dependent defaults only until priorities are deliberately chosen", async () => {
    missing = true;
    render(<Tree />);
    await loaded();
    expect(state.draft.rankingPriorities).toEqual(["MONTHLY_FEE"]);
    act(() => state.chooseOrigin(address));
    expect(state.draft.rankingPriorities).toEqual([
      "TRAVEL_TIME",
      "MONTHLY_FEE",
    ]);
    act(() => state.removeOrigin());
    expect(state.draft.rankingPriorities).toEqual(["MONTHLY_FEE"]);
    act(() =>
      state.setDraft({
        ...state.draft,
        rankingPriorities: ["RATING"],
      } as unknown as PreferenceDraft),
    );
    act(() => state.chooseOrigin(address));
    expect(state.draft.rankingPriorities).toEqual(["RATING"]);
  });

  it("preserves saved priorities on origin selection and removes a sole travel priority safely", async () => {
    render(<Tree />);
    await loaded();
    act(() => state.chooseOrigin(address));
    expect(state.draft.rankingPriorities).toEqual(["MONTHLY_FEE"]);
    act(() =>
      state.setDraft({ ...state.draft, rankingPriorities: ["TRAVEL_TIME"] }),
    );
    act(() => state.removeOrigin());
    expect(state.draft.origin).toBeNull();
    expect(state.draft.rankingPriorities).toEqual(["MONTHLY_FEE"]);
    expect(calls().some(([, options]) => options?.method)).toBe(false);
    await act(async () => {
      await state.save();
    });
    expect(calls().some(([, options]) => options?.method === "PUT")).toBe(
      false,
    ); // back to saved state
  });

  it("PATCHes/ranks only, preserving classifications and context across Results remounts", async () => {
    const view = render(<Tree results />);
    await loaded();
    await screen.findByText("Centre a");
    const original = structuredClone(state.result!);
    await changePriorities();
    expect(searches()).toHaveLength(1);
    expect(
      calls().filter(([, options]) => options?.method === "PUT"),
    ).toHaveLength(0);
    expect(
      calls().find(([path]) => path.endsWith("/priorities"))?.[1],
    ).toMatchObject({
      method: "PATCH",
      body: JSON.stringify({ rankingPriorities: ["RATING", "MONTHLY_FEE"] }),
    });
    expect(
      calls().find(([path]) => path.endsWith("/matches/rank"))?.[1],
    ).toMatchObject({
      method: "POST",
      body: JSON.stringify({ resultSetId: "synthetic-set" }),
    });
    expect(state.result?.matches).toEqual([...original.matches].reverse());
    expect(state.result?.nonMatches).toEqual(original.nonMatches);
    expect(state.result?.providerState).toBe("UNAVAILABLE");
    expect(state.result?.child).toEqual(original.child);
    expect(state.result?.preferences).toEqual(original.preferences);
    // The order is shown in the search bar above Results, not on the page.
    expect(state.result?.rankingPriorities).toEqual(["MONTHLY_FEE"]);
    view.rerender(<Tree />);
    view.rerender(<Tree results />);
    await screen.findByText("Centre b");
    expect(searches()).toHaveLength(1);
  });

  it("saves priorities without a cached result; the first Results visit classifies normally", async () => {
    const view = render(<Tree />);
    await loaded();
    await changePriorities();
    expect(calls().some(([path]) => path.endsWith("/matches/rank"))).toBe(
      false,
    );
    expect(searches()).toHaveLength(0);
    view.rerender(<Tree results />);
    await screen.findByText("Centre a");
    expect(searches()).toHaveLength(1);
  });

  it("shows stale recovery without silently classifying or discarding the successful save", async () => {
    render(<Tree results />);
    await loaded();
    await screen.findByText("Centre a");
    rankFailure = new ApiError(409, "RESULTS_STALE", "Run matching again");
    await changePriorities();
    expect(state.dirty).toBe(false);
    expect(state.message).toBe("Preferences saved.");
    expect(state.stale).toBe(true);
    expect(screen.queryByText("Centre a")).toBeNull();
    expect(searches()).toHaveLength(1);
    fireEvent.click(screen.getByText("Find matches again"));
    await screen.findByText("Centre a");
    expect(state.stale).toBe(false);
    expect(searches()).toHaveLength(2);
  });

  it("retries a failed rank without repeating the saved mutation or fresh matching", async () => {
    render(<Tree results />);
    await loaded();
    await screen.findByText("Centre a");
    rankFailure = new ApiError(
      503,
      "PROVIDER_UNAVAILABLE",
      "Try ranking again",
    );
    await changePriorities();
    expect(state.rankingPending).toBe(true);
    expect(state.dirty).toBe(false);
    expect(screen.queryByText("Centre a")).toBeNull();
    rankFailure = null;
    fireEvent.click(screen.getByText("Retry ranking"));
    await screen.findByText("Centre a");
    expect(
      calls().filter(([path]) => path.endsWith("/priorities")),
    ).toHaveLength(1);
    expect(searches()).toHaveLength(1);
  });

  it("directs invalid preferences found during ranking to correction and resets on child switch", async () => {
    const view = render(<Tree results />);
    await screen.findByText("Centre a");
    rankFailure = new ApiError(
      409,
      "PREFERENCES_INVALID",
      "Update preferences for this child",
    );
    await changePriorities();
    expect(
      screen.getByRole("link", { name: "Review preferences" }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retry ranking" })).toBeNull();
    environment.selected = { ...environment.selected, child_id: "child-two" };
    view.rerender(<Tree results />);
    await screen.findByText("Centre a");
    expect(state.preferenceAction).toBeNull();
  });

  it("invalidates eligibility edits and rematches on Results, not while editing", async () => {
    const view = render(<Tree results />);
    await loaded();
    await screen.findByText("Centre a");
    view.rerender(<Tree />);
    act(() => state.setDraft({ ...state.draft, budget: 60 }));
    await act(async () => {
      await state.save();
    });
    expect(state.result).toBeNull();
    expect(
      calls().filter(([, options]) => options?.method === "PUT"),
    ).toHaveLength(1);
    expect(searches()).toHaveLength(1);
    view.rerender(<Tree results />);
    await screen.findByText("Centre a");
    expect(searches()).toHaveLength(2);
  });

  it("retains a failed priority draft and does not attempt ranking", async () => {
    render(<Tree />);
    await loaded();
    environment.api.request.mockRejectedValueOnce(
      new ApiError(503, "SAVE_FAILED", "Save failed"),
    );
    await changePriorities();
    expect(state.dirty).toBe(true);
    expect(state.draft.rankingPriorities).toEqual(["RATING", "MONTHLY_FEE"]);
    expect(state.error).toBe("Save failed");
    expect(calls().some(([path]) => path.endsWith("/matches/rank"))).toBe(
      false,
    );
  });

  it("detects local cache expiry without extending its lifetime or silently rematching", async () => {
    const view = render(<Tree results />);
    await loaded();
    await screen.findByText("Centre a");
    view.rerender(<Tree />);
    const later = Date.now() + 11 * 60_000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    view.rerender(<Tree results />);
    await screen.findByText("Find matches again");
    expect(screen.queryByText("Centre a")).toBeNull();
    expect(searches()).toHaveLength(1);
    fireEvent.click(screen.getByText("Find matches again"));
    await screen.findByText("Centre a");
    expect(searches()).toHaveLength(2);
  });

  it("persists origin removal and other draft changes together only on Save", async () => {
    render(<Tree />);
    await loaded();
    act(() => state.chooseOrigin(address));
    // A saved origin needs a departure time for each lesson time.
    act(() =>
      state.setDraft({
        ...state.draft,
        availabilitySlots: state.draft.availabilitySlots.map((slot) => ({
          ...slot,
          departureTime: "15:00",
        })),
      }),
    );
    await act(async () => {
      await state.save();
    });
    act(() =>
      state.setDraft({
        ...state.draft,
        rankingPriorities: ["TRAVEL_TIME"],
        budget: 80,
      }),
    );
    act(() => state.removeOrigin());
    expect(
      calls().filter(([, options]) => options?.method === "PUT"),
    ).toHaveLength(1);
    await act(async () => {
      await state.save();
    });
    const put = calls()
      .filter(([, options]) => options?.method === "PUT")
      .at(-1);
    expect(JSON.parse(put?.[1].body)).toMatchObject({
      origin: null,
      rankingPriorities: ["MONTHLY_FEE"],
      budget: 80,
    });
    expect(calls().some(([, options]) => options?.method === "DELETE")).toBe(
      false,
    );
  });

  it("ignores a late successful preference save after the selected child changes", async () => {
    const view = render(<Tree />);
    await loaded();
    act(() => state.setDraft({ ...state.draft, budget: 90 }));
    const late = deferred<object>();
    environment.api.request.mockReturnValueOnce(late.promise);
    let pending!: Promise<boolean>;
    act(() => {
      pending = state.save();
    });
    environment.selected = { ...environment.selected, child_id: "child-two" };
    view.rerender(<Tree />);
    await loaded();
    await act(async () => {
      late.resolve({});
      expect(await pending).toBe(false);
    });
    expect(state.draft.budget).toBe(50);
    expect(state.message).toBe("");
    expect(state.dirty).toBe(false);
  });

  it("recovers a failed preference load before starting matching", async () => {
    environment.api.request.mockRejectedValueOnce(
      new ApiError(503, "LOAD_FAILED", "Preferences unavailable"),
    );
    // Without StrictMode here, deliberately fail the one initial request rather than its synthetic replay.
    render(
      <MemoryRouter>
        <PreferenceProvider>
          <Probe />
          <ResultsPage />
        </PreferenceProvider>
      </MemoryRouter>,
    );
    await screen.findByText("Preferences unavailable");
    expect(searches()).toHaveLength(0);
    fireEvent.click(screen.getByText("Retry loading preferences"));
    await screen.findByText("Centre a");
    expect(searches()).toHaveLength(1);
  });

  it("preserves cached results and ranking when the public map point changes", async () => {
    const view = render(<Tree results />);
    await screen.findByText("Centre a");
    environment.point = { latitude: 1.4, longitude: 103.9 };
    view.rerender(<Tree results />);
    await changePriorities();
    expect(searches()).toHaveLength(1);
    expect(searches()[0]?.[0]).toBe("/children/child-one/matches");
    expect(
      calls().find(([path]) => path.endsWith("/matches/rank"))?.[1].body,
    ).toBe(JSON.stringify({ resultSetId: "synthetic-set" }));
  });

  it("does not supersede a nationwide matching request when the map changes", async () => {
    const view = render(<Tree />);
    await loaded();
    const late = deferred<MatchingResponse>();
    environment.api.request.mockReturnValueOnce(late.promise);
    let pending!: Promise<void>;
    act(() => {
      pending = state.ensureMatches();
    });
    environment.point = { latitude: 1.4, longitude: 103.9 };
    view.rerender(<Tree results />);
    await act(async () => {
      late.resolve(results());
      await pending;
    });
    await screen.findByText("Centre a");
    expect(searches()).toHaveLength(1);
    expect(searches()[0]?.[0]).not.toContain("latitude");
  });

  it("clears results on child switch and ignores a late previous-child rank", async () => {
    const view = render(<Tree />);
    await loaded();
    await act(async () => {
      await state.ensureMatches();
    });
    const late = deferred<MatchingResponse>();
    environment.api.request.mockReturnValueOnce(late.promise);
    let pending!: Promise<void>;
    act(() => {
      pending = state.retryRanking();
    });
    environment.selected = { ...environment.selected, child_id: "child-two" };
    view.rerender(<Tree />);
    await loaded();
    expect(state.result).toBeNull();
    await act(async () => {
      late.resolve(results());
      await pending;
    });
    expect(state.result).toBeNull();
    expect(state.matchBusy).toBe(false);
    expect(state.dirty).toBe(false);
  });

  it("keeps results across same-identity refresh but clears them on account change/logout", async () => {
    const view = render(<Tree />);
    await loaded();
    await act(async () => {
      await state.ensureMatches();
    });
    environment.account = { ...environment.account! };
    view.rerender(<Tree />);
    expect(state.result?.resultSetId).toBe("synthetic-set");
    environment.account = { ...environment.account!, account_id: "parent-two" };
    view.rerender(<Tree />);
    await loaded();
    expect(state.result).toBeNull();
    await act(async () => {
      await state.ensureMatches();
    });
    environment.account = null;
    view.rerender(<Tree />);
    expect(state.result).toBeNull();
    expect(state.loaded).toBe(false);
  });
});
