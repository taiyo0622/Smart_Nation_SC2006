import {
  foundUsingKey,
  type FoundUsingSnapshot,
} from "../../src/domain/shortlistContext";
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
import {
  ShortlistProvider,
  useShortlist,
  type ShortlistResponse,
  type ShortlistEntry,
} from "../src/contexts/ShortlistContext";
import { ShortlistPage } from "../src/pages/ShortlistPage";
import { CentreCard } from "../src/pages/BrowsePage";
import { DetailsPage } from "../src/pages/DetailsPage";
import { ResultsPage } from "../src/pages/ResultsPage";
import {
  ShortlistToggle,
  ShortlistStatus,
} from "../src/components/ShortlistToggle";
import { matchingFixture } from "../dev-preview/matching.fixture";
import { ApiError } from "../src/api";
import type { ChildProfile } from "../src/types";
const env = vi.hoisted(() => ({
  account: { account_id: "parent-a", role: "PARENT", status: "ACTIVE" } as {
    account_id: string;
    role: string;
    status: string;
  } | null,
  selected: null as ChildProfile | null,
  dirty: false,
  discoveryContext: null as FoundUsingSnapshot | null,
  api: { request: vi.fn() },
}));
vi.mock("../src/contexts/DiscoveryContext", () => ({
  useDiscovery: () => ({
    filters: {},
    hasSearchLocation: false,
    resultContext: env.discoveryContext,
  }),
}));
vi.mock("../src/contexts/AuthContext", () => ({
  useAuth: () => ({ ...env, loading: false }),
}));
vi.mock("../src/contexts/ChildContext", () => ({ useChildren: () => env }));
vi.mock("../src/contexts/PreferenceContext", () => ({
  usePreferences: () => ({
    ...env,
    result: matchingFixture(),
    ensureMatches: () => {},
    loaded: true,
    preferenceAction: null,
  }),
}));
let state: ReturnType<typeof useShortlist>;
function Probe() {
  state = useShortlist();
  return null;
}
let saved: ShortlistEntry[], listError: boolean, writeError: boolean;
const fixture = matchingFixture();
const entry = (): ShortlistEntry => ({
  centreId: fixture.matches[0]!.centre.centre_id,
  centre: structuredClone(fixture.matches[0]!.centre),
  matching: null,
  addedAt: new Date().toISOString(),
});
function response(): ShortlistResponse {
  return {
    entries: structuredClone(saved),
    context: null,
    matchingContextState: "NO_CHILD",
    needsMatchingContext: true,
    matchingError: null,
  };
}
function lessonsEntry(
  id: string,
  name: string,
  lessons: { subject: string; day: string }[],
): ShortlistEntry {
  const value = entry();
  value.centreId = id;
  value.centre!.centre_id = id;
  value.centre!.name = name;
  value.centre!.subjects_offered = [
    ...new Set(lessons.map((lesson) => lesson.subject)),
  ];
  value.centre!.sessions = lessons.map((lesson, index) => ({
    ...fixture.matches[0]!.session!,
    ...lesson,
    centre_id: id,
    session_id: `${id}-${index}`,
  }));
  return value;
}
function filterFixture() {
  return [
    lessonsEntry("cross", "Mixed day studio", [
      { subject: "MATHEMATICS", day: "MONDAY" },
      { subject: "ENGLISH", day: "TUESDAY" },
    ]),
    lessonsEntry("same", "Tuesday maths studio", [
      { subject: "MATHEMATICS", day: "TUESDAY" },
    ]),
  ];
}
function Tree({
  page = false,
  place = false,
  context,
}: {
  page?: boolean;
  place?: boolean;
  context?: FoundUsingSnapshot;
}) {
  return (
    <MemoryRouter>
      <ShortlistProvider>
        <Probe />
        {page ? (
          <ShortlistPage />
        ) : (
          <>
            <ShortlistStatus />
            <ShortlistToggle
              {...(context ? { context } : {})}
              {...(place
                ? { placeId: "synthetic-place" }
                : { centreId: entry().centreId })}
            />
          </>
        )}
      </ShortlistProvider>
    </MemoryRouter>
  );
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}
async function contextRecorded() {
  await waitFor(() => {
    expect(state.busy).toBe(false);
    expect(
      state.entries.some((entry) => (entry.foundContexts?.length ?? 0) > 0),
    ).toBe(true);
  });
  expect(screen.queryByRole("button", { name: "Context saved" })).toBeNull();
  expect(screen.queryByText("Search context saved.")).toBeNull();
  expect(
    screen.queryByText("This search context is already recorded."),
  ).toBeNull();
}
beforeEach(() => {
  env.account = { account_id: "parent-a", role: "PARENT", status: "ACTIVE" };
  env.selected = structuredClone(fixture.child);
  env.dirty = false;
  env.discoveryContext = null;
  saved = [];
  listError = false;
  writeError = false;
  env.api.request
    .mockReset()
    .mockImplementation(async (path: string, options?: RequestInit) => {
      if (options?.method) {
        if (writeError)
          throw new ApiError(
            409,
            "SHORTLIST_FULL",
            "Remove a saved centre before adding another",
          );
        if (options.method === "DELETE") {
          saved = saved.filter(
            (value) =>
              value.centreId !== decodeURIComponent(path.split("/").at(-1)!),
          );
          return;
        }
        if (!saved.some((value) => value.centreId === entry().centreId))
          saved.push(entry());
        const current = saved.find(
          (value) => value.centreId === entry().centreId,
        )!;
        const snapshot = options.body
          ? (JSON.parse(options.body as string)
              .foundUsing as FoundUsingSnapshot)
          : undefined;
        let contextAdded = false;
        if (
          snapshot &&
          !(current.foundContexts ?? []).some(
            (value) =>
              foundUsingKey(value.snapshot) === foundUsingKey(snapshot),
          )
        ) {
          current.foundContexts = [
            ...(current.foundContexts ?? []),
            {
              id: `context-${current.foundContexts?.length ?? 0}`,
              capturedAt: "2026-10-16T00:00:00Z",
              snapshot,
            },
          ];
          contextAdded = true;
        }
        return {
          centreId: entry().centreId,
          added: true,
          contextAdded,
          foundContexts: structuredClone(current.foundContexts ?? []),
        };
      }
      if (path.startsWith("/shortlist")) {
        if (path === "/shortlist" && listError)
          throw new Error("Synthetic load failure");
        return response();
      }
      if (path.startsWith("/centres/places/"))
        return {
          placeId: "synthetic-place",
          name: "Provider-only synthetic listing",
          address: "Synthetic address",
        };
      if (path.startsWith("/centres/"))
        return {
          centre: entry().centre,
          snapshot: null,
          approvalLabel: "Approved centre",
          providerState: "UNAVAILABLE",
        };
      throw new Error(`Unexpected synthetic request ${path}`);
    });
});
afterEach(cleanup);
describe("T03 provider-backed shortlist", () => {
  it("adds a different search context to an existing centre at capacity and disables identical replay", async () => {
    saved = Array.from({ length: 20 }, (_, i) => ({
      ...entry(),
      centreId: i === 0 ? entry().centreId : `other-${i}`,
    }));
    const view = render(
      <Tree context={{ source: "DETAILS", note: "Maths for Emma" }} />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Save note / context" }),
    );
    await contextRecorded();
    expect(state.entries).toHaveLength(20);
    expect(state.entries[0]!.foundContexts).toHaveLength(1);
    view.rerender(<Tree context={{ source: "DETAILS" }} />);
    fireEvent.change(
      screen.getByLabelText("Why save this centre? · optional"),
      { target: { value: "English for Ben" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Save note / context" }),
    );
    await contextRecorded();
    expect(state.entries[0]!.foundContexts).toHaveLength(2);
    expect(state.entries).toHaveLength(20);
  });
  it("keeps server-confirmed tags when a subsequent membership refresh fails", async () => {
    render(<Tree context={{ source: "DETAILS" }} />);
    const button = await screen.findByRole("button", {
      name: "Save to shortlist",
    });
    fireEvent.change(
      screen.getByLabelText("Why save this centre? · optional"),
      { target: { value: "Weekend English" } },
    );
    listError = true;
    fireEvent.click(button);
    await contextRecorded();
    expect(state.entries[0]!.foundContexts?.[0]?.snapshot).toEqual({
      source: "DETAILS",
      note: "Weekend English",
    });
  });
  it("clears note drafts immediately when the account changes", async () => {
    const view = render(<Tree context={{ source: "DETAILS" }} />);
    await screen.findByRole("button", { name: "Save to shortlist" });
    fireEvent.change(
      screen.getByLabelText("Why save this centre? · optional"),
      { target: { value: "Private draft" } },
    );
    env.account = { ...env.account!, account_id: "parent-b" };
    view.rerender(<Tree context={{ source: "DETAILS" }} />);
    expect(
      (
        screen.getByLabelText(
          "Why save this centre? · optional",
        ) as HTMLInputElement
      ).value,
    ).toBe("");
  });
  it("saves the displayed matching child/context instead of the newly selected child or draft", async () => {
    env.selected = {
      ...env.selected!,
      name: "Different child",
      level: "P1",
      subjects: ["ENGLISH"],
    };
    env.dirty = true;
    render(
      <MemoryRouter>
        <ShortlistProvider>
          <Probe />
          <ResultsPage />
        </ShortlistProvider>
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(
        screen.getAllByRole("button", { name: "Save to shortlist" }),
      ).toHaveLength(2),
    );
    fireEvent.click(
      screen.getAllByRole("button", { name: "Save to shortlist" })[0]!,
    );
    await contextRecorded();
    const call = env.api.request.mock.calls.find(
      ([, options]) => options?.method === "PUT",
    )!;
    expect(JSON.parse(call[1].body as string).foundUsing).toMatchObject({
      source: "MATCHING",
      child: { name: fixture.child.name, level: "P4" },
      subject: "MATHEMATICS",
      budget: { amount: 50, unit: "HOURLY" },
    });
  });
  it("renders historical tags without using them to filter or claiming a current match", async () => {
    const value = entry();
    value.foundContexts = [
      {
        id: "historic",
        capturedAt: "2026-10-16T00:00:00Z",
        snapshot: {
          source: "MATCHING",
          child: { name: "Earlier child", level: "P4" },
          subject: "ENGLISH",
          budget: { amount: 50, unit: "HOURLY" },
          regions: ["WEST"],
          availability: [
            { day: "MONDAY", startTime: "16:00", endTime: "18:00" },
          ],
          travel: null,
          ranking: ["MONTHLY_FEE"],
          wasMatch: false,
          reason: "Over budget",
        },
      },
    ];
    saved = [value];
    render(<Tree page />);
    await screen.findByText(/Earlier child · P4 · English/);
    expect(
      screen.getByText("Was a non-match when saved: Over budget"),
    ).toBeTruthy();
    expect(
      within(screen.getByRole("combobox", { name: "Subject" })).queryByRole(
        "option",
        { name: "English" },
      ),
    ).toBeNull();
    expect(screen.getByText("Showing 1 of 1 saved centres")).toBeTruthy();
  });
  it("saves discovery's completed request context without applying the selected child's preferences", async () => {
    env.discoveryContext = {
      source: "DISCOVERY",
      level: "P4",
      subject: "ENGLISH",
      region: null,
      maxHourlyFee: 45,
      scope: { kind: "RADIUS", latitude: 1.44, longitude: 103.82, radiusKm: 5 },
      locationLabel: "Applied map address",
    };
    render(
      <MemoryRouter>
        <ShortlistProvider>
          <Probe />
          <CentreCard
            result={{ centre: entry().centre!, snapshot: null, distanceKm: 1 }}
            number={1}
          />
        </ShortlistProvider>
      </MemoryRouter>,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Save to shortlist" }),
    );
    await contextRecorded();
    const call = env.api.request.mock.calls.find(
      ([, options]) => options?.method === "PUT",
    )!;
    expect(JSON.parse(call[1].body as string).foundUsing).toEqual(
      env.discoveryContext,
    );
  });
  it("saves and removes without duplicate entries", async () => {
    render(<Tree />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Save to shortlist" }),
    );
    const remove = await screen.findByRole("button", {
      name: "Remove from shortlist",
    });
    expect(state.entries).toHaveLength(1);
    fireEvent.click(remove);
    await screen.findByRole("button", { name: "Save to shortlist" });
    expect(state.entries).toHaveLength(0);
  });
  it("imports a provider reference once and uses its returned centre ID for removal", async () => {
    render(<Tree place />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Save to shortlist" }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Remove from shortlist" }),
    );
    await waitFor(() => expect(state.entries).toHaveLength(0));
    expect(
      env.api.request.mock.calls.some(
        ([path, options]) =>
          path === "/shortlist/places/synthetic-place" &&
          options.method === "PUT",
      ),
    ).toBe(true);
    expect(
      env.api.request.mock.calls.some(
        ([path, options]) =>
          path === `/shortlist/${entry().centreId}` &&
          options.method === "DELETE",
      ),
    ).toBe(true);
  });
  it("prevents rapid duplicate writes while the first request is pending", async () => {
    const pending = deferred<{ added: boolean }>();
    const original = env.api.request.getMockImplementation()!;
    env.api.request.mockImplementation((path, options) =>
      options?.method ? pending.promise : original(path, options),
    );
    render(<Tree />);
    const button = await screen.findByRole("button", {
      name: "Save to shortlist",
    });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(
      env.api.request.mock.calls.filter(
        ([, options]) => options?.method === "PUT",
      ),
    ).toHaveLength(1);
    await act(async () => pending.resolve({ added: true }));
  });
  it("keeps server-confirmed membership when its refresh fails", async () => {
    render(<Tree />);
    const button = await screen.findByRole("button", {
      name: "Save to shortlist",
    });
    listError = true;
    fireEvent.click(button);
    await screen.findByRole("button", { name: "Remove from shortlist" });
    expect(state.entries).toHaveLength(1);
    expect(screen.getByText(/Synthetic load failure/)).toBeTruthy();
  });
  it("retries an initial membership failure without interpreting it as an empty shortlist", async () => {
    listError = true;
    render(<Tree />);
    await screen.findByText(/Synthetic load failure/);
    expect(state.loaded).toBe(false);
    expect(
      screen.queryByRole("button", { name: "Save to shortlist" }),
    ).toBeNull();
    listError = false;
    fireEvent.click(
      screen.getAllByRole("button", { name: "Retry saved list" })[0]!,
    );
    await screen.findByRole("button", { name: "Save to shortlist" });
  });
  it("retains membership and permits retry after a failed write", async () => {
    writeError = true;
    render(<Tree />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Save to shortlist" }),
    );
    await screen.findByText(/Remove a saved centre before adding another/);
    expect(state.entries).toHaveLength(0);
    writeError = false;
    fireEvent.click(screen.getByRole("button", { name: "Save to shortlist" }));
    await screen.findByRole("button", { name: "Remove from shortlist" });
  });
  it("counts unavailable entries towards twenty and removal frees capacity", async () => {
    saved = Array.from({ length: 20 }, (_, i) => ({
      ...entry(),
      centreId: `hidden-${i}`,
      centre: null,
    }));
    render(<Tree page />);
    await screen.findByText("20/20 centres saved");
    expect(screen.getAllByText("Unavailable centre")).toHaveLength(20);
    fireEvent.click(
      screen.getAllByRole("button", { name: "Remove from shortlist" })[0]!,
    );
    await screen.findByText("19/20 centres saved");
    expect(saved).toHaveLength(19);
  });
  it("blocks new saves at account-wide capacity", async () => {
    saved = Array.from({ length: 20 }, (_, i) => ({
      ...entry(),
      centreId: `other-${i}`,
    }));
    render(<Tree />);
    const button = await screen.findByRole("button", {
      name: "Save to shortlist",
    });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Shortlist full/)).toBeTruthy();
  });
  it("shows empty guidance", async () => {
    render(<Tree page />);
    await screen.findByText("Start your shortlist");
    expect(
      screen.getByRole("link", { name: "Find centres on the map" }),
    ).toBeTruthy();
  });
  it("shows all saved centres without a child, preferences or matching requests", async () => {
    env.selected = null;
    saved = [entry()];
    render(<Tree page />);
    await screen.findByText(fixture.matches[0]!.centre.name!);
    expect(screen.queryByText("Saved constraints used")).toBeNull();
    expect(
      screen.queryByText(
        /Reviewing for|Save preferences|Add or select a child|Not a match/,
      ),
    ).toBeNull();
    expect(
      env.api.request.mock.calls.every(([path]) => path === "/shortlist"),
    ).toBe(true);
  });
  it("preserves membership and filters when child or preference state changes", async () => {
    saved = filterFixture();
    const view = render(<Tree page />);
    await screen.findByText("Mixed day studio");
    fireEvent.change(screen.getByRole("combobox", { name: "Subject" }), {
      target: { value: "ENGLISH" },
    });
    const calls = env.api.request.mock.calls.length;
    env.selected = {
      ...env.selected!,
      child_id: "second-child",
      name: "Second child",
      subjects: ["SCIENCE"],
      level: "P1",
    };
    env.dirty = true;
    view.rerender(<Tree page />);
    expect(screen.getByText("Mixed day studio")).toBeTruthy();
    expect(screen.queryByText("Tuesday maths studio")).toBeNull();
    expect(state.subjectFilter).toBe("ENGLISH");
    expect(state.entries).toHaveLength(2);
    expect(env.api.request.mock.calls.length).toBe(calls);
  });
  it("filters by subject/day on one Session and scopes options to the other filter", async () => {
    saved = filterFixture();
    render(<Tree page />);
    await screen.findByText("Mixed day studio");
    const subject = screen.getByRole("combobox", { name: "Subject" });
    const day = screen.getByRole("combobox", { name: "Lesson day" });
    expect(
      within(subject).queryByRole("option", { name: "Science" }),
    ).toBeNull();
    fireEvent.change(subject, { target: { value: "ENGLISH" } });
    expect(screen.queryByText("Tuesday maths studio")).toBeNull();
    expect(within(day).queryByRole("option", { name: "Monday" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    fireEvent.change(day, { target: { value: "TUESDAY" } });
    fireEvent.change(subject, { target: { value: "MATHEMATICS" } });
    expect(screen.getByText("Tuesday maths studio")).toBeTruthy();
    expect(screen.queryByText("Mixed day studio")).toBeNull();
    expect(screen.getByText("Showing 1 of 2 saved centres")).toBeTruthy();
    expect(screen.getByText("2/20 centres saved")).toBeTruthy();
    expect(
      env.api.request.mock.calls.some(([, options]) => options?.method),
    ).toBe(false);
  });
  it("keeps filters across page navigation and allows clearing them", async () => {
    saved = filterFixture();
    const view = render(<Tree page />);
    await screen.findByText("Mixed day studio");
    fireEvent.change(screen.getByRole("combobox", { name: "Subject" }), {
      target: { value: "ENGLISH" },
    });
    view.rerender(<Tree />);
    expect(state.subjectFilter).toBe("ENGLISH");
    view.rerender(<Tree page />);
    await screen.findByRole("button", { name: "Clear filters" });
    expect(screen.queryByText("Tuesday maths studio")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await screen.findByText("Tuesday maths studio");
  });
  it("recovers invalid selections after removing the last centre with a subject/day", async () => {
    saved = filterFixture();
    render(<Tree page />);
    await screen.findByText("Mixed day studio");
    fireEvent.change(screen.getByRole("combobox", { name: "Subject" }), {
      target: { value: "ENGLISH" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Lesson day" }), {
      target: { value: "TUESDAY" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Remove from shortlist" }),
    );
    await screen.findByText("Tuesday maths studio");
    expect(state.subjectFilter).toBe("");
    expect(
      within(screen.getByRole("combobox", { name: "Subject" })).queryByRole(
        "option",
        { name: "English" },
      ),
    ).toBeNull();
  });
  it("supports subject-only metadata without inventing timetable days and keeps unknown entries in All", async () => {
    const metadata = lessonsEntry("science", "Science without timetable", []);
    metadata.centre!.subjects_offered = ["SCIENCE"];
    const unknown = lessonsEntry("provider", "Provider without lessons", []);
    saved = [
      metadata,
      unknown,
      { ...entry(), centreId: "hidden", centre: null },
    ];
    render(<Tree page />);
    await screen.findByText("Science without timetable");
    expect(screen.getByText("Provider without lessons")).toBeTruthy();
    expect(screen.getByText("Unavailable centre")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Subject" }), {
      target: { value: "SCIENCE" },
    });
    expect(screen.queryByText("Provider without lessons")).toBeNull();
    expect(screen.queryByText("Unavailable centre")).toBeNull();
    expect(
      within(screen.getByRole("combobox", { name: "Lesson day" })).getAllByRole(
        "option",
      ),
    ).toHaveLength(1);
    expect(screen.getByText("3/20 centres saved")).toBeTruthy();
  });
  it("recovers removed filter options after reloading current published data", async () => {
    saved = filterFixture();
    render(<Tree page />);
    await screen.findByText("Mixed day studio");
    fireEvent.change(screen.getByRole("combobox", { name: "Subject" }), {
      target: { value: "ENGLISH" },
    });
    saved = [saved[1]!];
    fireEvent.click(screen.getByRole("button", { name: "Refresh shortlist" }));
    await screen.findByText("Tuesday maths studio");
    expect(state.subjectFilter).toBe("");
  });
  it("allows the twentieth save and blocks a twenty-first without counting only filtered entries", async () => {
    saved = Array.from({ length: 19 }, (_, i) => ({
      ...entry(),
      centreId: `other-${i}`,
    }));
    render(<Tree />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Save to shortlist" }),
    );
    await screen.findByRole("button", { name: "Remove from shortlist" });
    expect(state.entries).toHaveLength(20);
    expect(saved).toHaveLength(20);
  });
  it("clears immediately on account switch and ignores the previous account's late list", async () => {
    const pending = deferred<ShortlistResponse>();
    const oldResponse = response();
    oldResponse.entries = [entry()];
    env.api.request.mockReturnValueOnce(pending.promise);
    const view = render(<Tree />);
    env.account = { ...env.account!, account_id: "parent-b" };
    view.rerender(<Tree />);
    await screen.findByRole("button", { name: "Save to shortlist" });
    await act(async () => pending.resolve(oldResponse));
    expect(state.entries).toHaveLength(0);
    env.account = null;
    view.rerender(<Tree />);
    expect(state.entries).toHaveLength(0);
    expect(
      screen.getByRole("link", { name: "Log in or register" }),
    ).toBeTruthy();
  });
  it("clears entries and controls when the role or active status changes", async () => {
    saved = [entry()];
    const view = render(<Tree />);
    await screen.findByRole("button", { name: "Remove from shortlist" });
    env.account = { ...env.account!, role: "TUITION_CENTRE" };
    view.rerender(<Tree />);
    expect(state.entries).toHaveLength(0);
    expect(screen.queryByRole("button")).toBeNull();
    env.account = { ...env.account!, role: "PARENT", status: "SUSPENDED" };
    view.rerender(<Tree />);
    expect(state.entries).toHaveLength(0);
  });
  it("keeps a failed provider import unsaved with a recovery message", async () => {
    const original = env.api.request.getMockImplementation()!;
    env.api.request.mockImplementation((path, options) =>
      options?.method === "PUT"
        ? Promise.reject(
            new ApiError(
              409,
              "PLACE_INCOMPLETE",
              "Provider address is incomplete. Retry when full details are available.",
            ),
          )
        : original(path, options),
    );
    render(<Tree place />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Save to shortlist" }),
    );
    await screen.findByText(/Provider address is incomplete/);
    expect(state.entries).toHaveLength(0);
    expect(
      screen.getByRole("button", { name: "Save to shortlist" }),
    ).toBeTruthy();
  });
  it("ignores an old-account write after switching accounts", async () => {
    const pending = deferred<{ added: boolean }>();
    const original = env.api.request.getMockImplementation()!;
    env.api.request.mockImplementation((path, options) =>
      options?.method === "PUT" ? pending.promise : original(path, options),
    );
    const view = render(<Tree />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Save to shortlist" }),
    );
    env.account = { ...env.account!, account_id: "parent-b" };
    view.rerender(<Tree />);
    await screen.findByRole("button", { name: "Save to shortlist" });
    await act(async () => pending.resolve({ added: true }));
    expect(state.entries).toHaveLength(0);
    expect(state.message).toBe("");
  });
  it("saves directly from a discovery result card without nesting its button in the details link", async () => {
    render(
      <MemoryRouter>
        <ShortlistProvider>
          <Probe />
          <CentreCard
            result={{ centre: entry().centre!, snapshot: null, distanceKm: 1 }}
            number={1}
          />
        </ShortlistProvider>
      </MemoryRouter>,
    );
    const button = await screen.findByRole("button", {
      name: "Save to shortlist",
    });
    expect(button.closest("a")).toBeNull();
    fireEvent.click(button);
    await screen.findByRole("button", { name: "Remove from shortlist" });
  });
  it("connects save to persisted centre details", async () => {
    render(
      <MemoryRouter initialEntries={[`/centres/${entry().centreId}`]}>
        <ShortlistProvider>
          <Probe />
          <Routes>
            <Route path="/centres/:id" element={<DetailsPage />} />
          </Routes>
        </ShortlistProvider>
      </MemoryRouter>,
    );
    await screen.findByRole("heading", {
      name: fixture.matches[0]!.centre.name!,
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Save to shortlist" }),
    );
    await screen.findByRole("button", { name: "Remove from shortlist" });
  });
  it("connects real controls to persisted and provider-only details", async () => {
    render(
      <MemoryRouter initialEntries={["/places/synthetic-place"]}>
        <ShortlistProvider>
          <Probe />
          <Routes>
            <Route path="/places/:placeId" element={<DetailsPage />} />
          </Routes>
        </ShortlistProvider>
      </MemoryRouter>,
    );
    await screen.findByText("Provider-only synthetic listing");
    fireEvent.click(
      await screen.findByRole("button", { name: "Save to shortlist" }),
    );
    await screen.findByRole("button", { name: "Remove from shortlist" });
  });
  it("connects save controls to both result sections", async () => {
    render(
      <MemoryRouter>
        <ShortlistProvider>
          <Probe />
          <ResultsPage />
        </ShortlistProvider>
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(
        screen.getAllByRole("button", { name: "Save to shortlist" }),
      ).toHaveLength(2),
    );
    fireEvent.click(
      screen.getAllByRole("button", { name: "Save to shortlist" })[0]!,
    );
    await screen.findByRole("button", { name: "Remove from shortlist" });
  });
});
