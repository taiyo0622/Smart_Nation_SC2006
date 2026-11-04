import { LessonCart } from "../src/components/LessonCart";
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
import { Link, MemoryRouter, Routes, Route } from "react-router-dom";
import {
  LessonShortlistProvider,
  useLessonShortlist,
  type LessonEntry,
} from "../src/contexts/LessonShortlistContext";
import { LessonSaveButton } from "../src/components/LessonSaveButton";
import { ShortlistPage } from "../src/pages/ShortlistPage";
import { LessonComparisonPage } from "../src/pages/LessonComparisonPage";
import { centreFixture } from "../../test/fixtures";
const env = vi.hoisted(() => ({
  account: { account_id: "parent-a", role: "PARENT", status: "ACTIVE" } as {
    account_id: string;
    role: string;
    status: string;
  } | null,
  api: { request: vi.fn() },
  captureTravelContext: vi.fn(),
  searchChild: null as { childId: string; level: string } | null,
}));
vi.mock("../src/contexts/AuthContext", () => ({
  useAuth: () => ({ ...env, loading: false }),
}));
vi.mock("../src/contexts/PreferenceContext", () => ({
  usePreferences: () => ({
    captureTravelContext: env.captureTravelContext,
    searchChild: env.searchChild,
  }),
  // The Shortlist page reads the current search only to offer "Find more".
  useOptionalPreferences: () => null,
}));
let saved: LessonEntry[], failRead: boolean, failWrite: boolean;
let state: ReturnType<typeof useLessonShortlist>;
const centre = centreFixture({
  centre_id: "centre-a",
  name: "Test Centre",
  offerings: [
    {
      subject: "MATHEMATICS",
      level: "P3",
      tutoringType: "GROUP",
      hourlyRate: 30,
    },
  ],
});
function entry(
  id = "one",
  subject = "MATHEMATICS",
  day = "MONDAY",
  level = "P3",
): LessonEntry {
  const lesson = {
    sessionId: id,
    centreName: "Test Centre",
    subject,
    level,
    tutoringType: "GROUP",
    day,
    startTime: "15:00",
    endTime: "16:00",
    fee: 30,
    feeUnit: "HOURLY" as const,
  };
  return {
    children: [],
    entryId: `entry-${id}`,
    centreId: centre.centre_id,
    sessionId: id,
    kind: "LESSON",
    centre: centre as LessonEntry["centre"],
    addedAt: new Date().toISOString(),
    foundContexts: [],
    lesson,
    savedLesson: { ...lesson },
    unavailable: false,
    changed: false,
  };
}
function Probe() {
  state = useLessonShortlist();
  return null;
}
function Tree() {
  return (
    <MemoryRouter initialEntries={["/shortlist"]}>
      <LessonShortlistProvider>
        <Probe />
        <LessonCart />
        <Link to="/shortlist">Saved route</Link>
        <Link to="/shortlist/compare">Compare route</Link>
        <Routes>
          <Route path="/shortlist" element={<ShortlistPage />} />
          <Route path="/shortlist/compare" element={<LessonComparisonPage />} />
          <Route
            path="/centres/:id"
            element={
              <>
                <LessonSaveButton sessionId="new" centreId="centre-a" />
              </>
            }
          />
        </Routes>
      </LessonShortlistProvider>
    </MemoryRouter>
  );
}
async function mount() {
  const tree = render(<Tree />);
  await waitFor(() => expect(state.loaded).toBe(true));
  return tree;
}
afterEach(cleanup);
beforeEach(() => {
  saved = [];
  env.captureTravelContext.mockReset();
  failRead = false;
  failWrite = false;
  env.searchChild = null;
  env.account = { account_id: "parent-a", role: "PARENT", status: "ACTIVE" };
  env.api.request.mockReset();
  env.api.request.mockImplementation(
    async (path: string, options: RequestInit = {}) => {
      if (path === "/children")
        return [
          { child_id: "alex", name: "Alex", level: "P3" },
          { child_id: "sam", name: "Sam", level: "P6" },
        ];
      if (path === "/shortlist/lesson-cart") {
        if (failWrite) throw new Error("Write failed");
        const body = JSON.parse(options.body as string);
        const entries = [];
        for (const item of body.items) {
          const result = await env.api.request(
            `/shortlist/lessons/${item.sessionId}`,
            { method: "PUT", body: JSON.stringify(item) },
          );
          const e = saved.find((e) => e.entryId === result.entry.entryId)!;
          e.children = [
            ...new Map(
              [
                ...(e.children ?? []),
                ...body.childIds.map((id: string) => ({
                  childId: id,
                  name: id === "alex" ? "Alex" : "Sam",
                })),
              ].map((c) => [c.childId, c]),
            ).values(),
          ];
          entries.push(structuredClone(e));
        }
        return { entries };
      }
      if (
        path.endsWith("/children") &&
        path.startsWith("/shortlist/entries/")
      ) {
        if (failWrite) throw new Error("Write failed");
        const e = saved.find((e) => e.entryId === path.split("/")[3])!;
        e.children = JSON.parse(options.body as string).childIds.map(
          (id: string) => ({
            childId: id,
            name: id === "alex" ? "Alex" : "Sam",
          }),
        );
        return { entry: structuredClone(e) };
      }
      if (path === "/shortlist/lessons") {
        if (failRead) throw new Error("Read failed");
        return { entries: structuredClone(saved) };
      }
      if (path.startsWith("/shortlist/entries/")) {
        if (failWrite) throw new Error("Write failed");
        saved = saved.filter((e) => e.entryId !== path.split("/").pop());
        return { removed: true };
      }
      if (path.startsWith("/shortlist/lessons/")) {
        if (failWrite) throw new Error("Write failed");
        const id = path.split("/").pop()!;
        const body = JSON.parse(options.body as string);
        let e = saved.find((e) => e.sessionId === id);
        const legacy = saved.find((e) => e.entryId === body.replaceEntryId);
        if (legacy) {
          e = {
            ...(e ?? entry(id)),
            entryId: legacy.entryId,
            addedAt: legacy.addedAt,
            foundContexts: [
              ...legacy.foundContexts,
              ...(e?.foundContexts ?? []),
            ],
          };
          saved = saved.filter((x) => x !== legacy && x.sessionId !== id);
          saved.push(e);
        } else if (!e) {
          e = entry(id);
          saved.push(e);
        }
        if (body.travelContext)
          e.foundContexts.push({
            id: `travel-${e.foundContexts.length}`,
            capturedAt: new Date().toISOString(),
            snapshot: {
              source: "DETAILS",
              travelContext: structuredClone(body.travelContext),
            },
          });
        return { entry: structuredClone(e), converted: !!legacy };
      }
      if (path === "/shortlist/compare-lessons") {
        const ids: string[] = JSON.parse(options.body as string).entryIds;
        const fees = saved
          .filter((e) => ids.includes(e.entryId))
          .map((e) => e.lesson!.fee!);
        return {
          columns: saved
            .filter((e) => ids.includes(e.entryId))
            .map((e) => ({ ...e })),
          subject: "MATHEMATICS",
          level: "P3",
          capturedAt: new Date().toISOString(),
          highlights: {
            lowestFee: saved
              .filter(
                (e) =>
                  ids.includes(e.entryId) &&
                  e.lesson!.fee === Math.min(...fees),
              )
              .map((e) => e.entryId),
          },
        };
      }
      throw new Error(`Unexpected request ${path}`);
    },
  );
});
describe("Lesson shortlist and comparison", () => {
  it("shows empty guidance without requiring child preferences", async () => {
    await mount();
    expect(screen.getByText("No saved lessons yet")).toBeTruthy();
    expect(
      env.api.request.mock.calls.every(
        ([p]) => p === "/shortlist/lessons" || p === "/children",
      ),
    ).toBe(true);
  });
  it("keeps two distinct lesson slots at the same centre", async () => {
    saved = [entry(), entry("two", "MATHEMATICS", "TUESDAY")];
    await mount();
    expect(
      screen.getAllByRole("button", { name: "Remove saved item" }),
    ).toHaveLength(2);
    expect(screen.getByText(/2\/20 items/)).toBeTruthy();
  });
  it("filters only the saved lesson instead of other sessions at its centre", async () => {
    saved = [
      entry("one", "MATHEMATICS", "MONDAY"),
      entry("two", "ENGLISH", "TUESDAY"),
    ];
    await mount();
    fireEvent.change(screen.getByLabelText("Subject"), {
      target: { value: "MATHEMATICS" },
    });
    expect(state.visibleEntries.map((e) => e.sessionId)).toEqual(["one"]);
    expect(state.lessonDays).toEqual(["MONDAY"]);
  });
  it("filters subject/year/day together", async () => {
    saved = [entry(), entry("two", "MATHEMATICS", "TUESDAY", "P4")];
    await mount();
    fireEvent.change(screen.getByLabelText("Academic year"), {
      target: { value: "P4" },
    });
    expect(state.visibleEntries.map((e) => e.sessionId)).toEqual(["two"]);
    expect(state.lessonDays).toEqual(["TUESDAY"]);
  });
  it("retains filters through comparison navigation", async () => {
    saved = [entry(), entry("two")];
    await mount();
    await act(async () => state.setSubject("MATHEMATICS"));
    fireEvent.click(screen.getByText("Compare route"));
    fireEvent.click(screen.getByText("Saved route"));
    expect(state.subject).toBe("MATHEMATICS");
  });
  it("clears invalid filters after the last matching saved lesson is removed", async () => {
    saved = [entry(), entry("two", "ENGLISH")];
    await mount();
    await act(async () => state.setSubject("MATHEMATICS"));
    await act(async () => state.remove("entry-one"));
    await waitFor(() => expect(state.subject).toBe(""));
    expect(state.entries).toHaveLength(1);
  });
  it("shows a legacy centre-only entry without assigning a lesson", async () => {
    saved = [
      {
        ...entry(),
        sessionId: null,
        kind: "CENTRE",
        lesson: null,
        savedLesson: null,
      },
    ];
    await mount();
    expect(screen.getByText("Centre-only save — choose a lesson")).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByRole("link", { name: "Choose a lesson" })).toBeTruthy();
  });
  it("explicitly converts a legacy save while retaining its timestamp/history and count", async () => {
    const old = {
      ...entry(),
      sessionId: null,
      kind: "CENTRE" as const,
      lesson: null,
      savedLesson: null,
    };
    saved = [old];
    await mount();
    fireEvent.click(screen.getByRole("link", { name: "Choose a lesson" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Add lesson" })).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Add lesson" }));
    await act(async () => state.confirmCart());
    await waitFor(() => expect(state.entries[0]?.sessionId).toBe("new"));
    expect(state.entries).toHaveLength(1);
    expect(state.entries[0]?.addedAt).toBe(old.addedAt);
    const call = env.api.request.mock.calls.find(
      ([p]) => p === "/shortlist/lesson-cart",
    )!;
    expect(JSON.parse(call[1].body).items[0].replaceEntryId).toBe(old.entryId);
  });
  it("queues without saving, reviews multiple child tags and confirms one shared item", async () => {
    await mount();
    await act(async () => state.queue("new", "centre-a", "Maths Monday"));
    expect(state.entries).toHaveLength(0);
    expect(state.cart).toHaveLength(1);
    expect(
      env.api.request.mock.calls.some(([p]) => p === "/shortlist/lesson-cart"),
    ).toBe(false);
    // The confirmation opens straight away; nothing is saved until confirmed.
    expect(state.cartOpen).toBe(true);
    await screen.findByRole("checkbox", { name: "Alex" });
    fireEvent.click(screen.getByRole("checkbox", { name: "Alex" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Sam" }));
    fireEvent.click(screen.getByRole("button", { name: "Save to shortlist" }));
    await waitFor(() => expect(state.cart).toHaveLength(0));
    expect(state.entries[0]!.children).toHaveLength(2);
    expect(state.entries).toHaveLength(1);
    expect(state.message).toBe("Saved to your shortlist.");
  });
  it("pre-tags the searched child and shows only children eligible for the lesson", async () => {
    env.searchChild = { childId: "alex", level: "P3" };
    await mount();
    await act(async () =>
      state.queue("new", "centre-a", "Maths Monday", undefined, {
        level: "P3",
      }),
    );
    expect(screen.getByText("Save this lesson?")).toBeTruthy();
    expect(state.cartChildIds).toEqual(["alex"]);
    expect(
      (
        (await screen.findByRole("checkbox", {
          name: "Alex",
        })) as HTMLInputElement
      ).checked,
    ).toBe(true);
    expect(screen.queryByText("Sam")).toBeNull();
    expect(screen.queryByRole("checkbox", { name: /Sam/ })).toBeNull();
    expect(screen.queryByText(/but this is a/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save to shortlist" }));
    await waitFor(() => expect(state.cart).toHaveLength(0));
    const call = env.api.request.mock.calls.find(
      ([p]) => p === "/shortlist/lesson-cart",
    )!;
    expect(JSON.parse(call[1].body).childIds).toEqual(["alex"]);
  });
  it("does not pre-tag the searched child for a lesson at another level", async () => {
    env.searchChild = { childId: "alex", level: "P3" };
    await mount();
    await act(async () =>
      state.queue("new", "centre-a", "S3 Maths", undefined, { level: "S3" }),
    );
    expect(state.cartChildIds).toEqual([]);
    expect(
      await screen.findByText(/No children match the selected lessons/),
    ).toBeTruthy();
    expect(screen.queryByRole("checkbox", { name: /Alex|Sam/ })).toBeNull();
    expect(screen.queryByText("Alex")).toBeNull();
    expect(screen.queryByText("Sam")).toBeNull();
    expect(await screen.findByText("Saving as unassigned")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Add another lesson first" }),
    );
    expect(state.cartOpen).toBe(false);
    expect(state.cart).toHaveLength(1);
  });
  it("retains cart, note and chosen children after failure and ignores rapid repeated confirms", async () => {
    await mount();
    await act(async () => {
      state.queue("new", "centre-a", "Maths");
      state.setNote("new", "Trial");
      state.setCartChildIds(["alex"]);
    });
    failWrite = true;
    await act(async () =>
      Promise.all([state.confirmCart(), state.confirmCart()]),
    );
    expect(state.cart).toHaveLength(1);
    expect(state.notes.new).toBe("Trial");
    expect(state.cartChildIds).toEqual(["alex"]);
    expect(
      env.api.request.mock.calls.filter(
        ([p]) => p === "/shortlist/lesson-cart",
      ),
    ).toHaveLength(1);
    failWrite = false;
    await act(async () => state.confirmCart());
    expect(state.cart).toHaveLength(0);
  });
  it("keeps pending lessons, notes and child choices when review is closed and reopened", async () => {
    await mount();
    await act(async () => {
      state.queue("new", "centre-a", "Trial lesson");
      state.setNote("new", "Ask about trial");
      state.setCartChildIds(["alex"]);
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Close lesson review" }),
    );
    expect(state.cart).toHaveLength(1);
    expect(state.cartChildIds).toEqual(["alex"]);
    fireEvent.click(screen.getByRole("button", { name: "Review and save" }));
    expect(
      (
        screen.getByRole("textbox", {
          name: "Note · optional",
        }) as HTMLInputElement
      ).value,
    ).toBe("Ask about trial");
    expect(
      (screen.getByRole("checkbox", { name: "Alex" }) as HTMLInputElement)
        .checked,
    ).toBe(true);
  });
  it("drops deleted child choices while keeping the pending lessons and notes", async () => {
    await mount();
    await act(async () => {
      state.queue("new", "centre-a", "Trial");
      state.setNote("new", "Keep this note");
      state.setCartChildIds(["alex"]);
    });
    env.api.request.mockImplementationOnce(async () => []);
    await act(async () => state.reloadChildren());
    expect(state.cartChildIds).toEqual([]);
    expect(state.cart).toHaveLength(1);
    expect(state.notes.new).toBe("Keep this note");
  });
  it("keeps confirmed cart entries after refresh failure and clears only their notes", async () => {
    await mount();
    await act(async () => {
      state.queue("new", "centre-a", "Trial");
      state.setNote("new", "Confirmed");
      state.setNote("other", "Keep draft");
    });
    env.api.request.mockImplementationOnce(async () => {
      failRead = true;
      return { entries: [entry("new")] };
    });
    await act(async () => state.confirmCart());
    expect(state.cart).toEqual([]);
    expect(state.entries[0]!.sessionId).toBe("new");
    expect(state.notes.new).toBeUndefined();
    expect(state.notes.other).toBe("Keep draft");
    expect(state.error).toMatch(/Read failed/);
  });
  it("filters saved lessons by manual child tags and keeps subject preferences irrelevant", async () => {
    saved = [
      { ...entry(), children: [{ childId: "alex", name: "Alex" }] },
      entry("two"),
    ];
    await mount();
    fireEvent.change(screen.getByRole("combobox", { name: "For child" }), {
      target: { value: "alex" },
    });
    expect(state.visibleEntries).toHaveLength(1);
    fireEvent.change(screen.getByRole("combobox", { name: "For child" }), {
      target: { value: "unassigned" },
    });
    expect(state.visibleEntries[0]!.sessionId).toBe("two");
    await act(async () => state.clearFilters());
    expect(state.visibleEntries).toHaveLength(2);
  });
  it("updates child tags in the assignment panel without changing saved membership", async () => {
    saved = [entry()];
    await mount();
    fireEvent.click(screen.getByRole("button", { name: "Edit children" }));
    await screen.findByRole("checkbox", { name: "Alex" });
    fireEvent.click(screen.getByRole("checkbox", { name: "Alex" }));
    fireEvent.click(screen.getByRole("button", { name: "Save child tags" }));
    await waitFor(() => expect(state.assignmentEntryId).toBe(""));
    expect(state.entries).toHaveLength(1);
    expect(state.entries[0]!.children[0]!.name).toBe("Alex");
  });
  it("compares every selected lesson independently of the retained shortlist child filter", async () => {
    saved = [
      { ...entry(), children: [{ childId: "alex", name: "Alex" }] },
      entry("two"),
    ];
    await mount();
    await act(async () => {
      state.select("entry-one");
      state.select("entry-two");
      state.setChildFilter("alex");
    });
    fireEvent.click(screen.getByRole("link", { name: "Compare route" }));
    await screen.findByRole("table");
    expect(screen.queryByRole("combobox", { name: "For child" })).toBeNull();
    expect(screen.getAllByRole("columnheader")).toHaveLength(3);
    // Equal fees are summarised once rather than flagged on every column.
    expect(screen.getByText("S$30/hour at every centre")).toBeTruthy();
    expect(screen.queryByText("Lowest fee")).toBeNull();
    expect(state.selected).toEqual(["entry-one", "entry-two"]);
    expect(state.childFilter).toBe("alex");
    fireEvent.click(screen.getByRole("link", { name: "Saved route" }));
    expect(screen.getByRole("combobox", { name: "For child" })).toHaveProperty(
      "value",
      "alex",
    );
    expect(state.visibleEntries.map((e) => e.entryId)).toEqual(["entry-one"]);
  });
  it("removes one saved lesson without removing its sibling", async () => {
    saved = [entry(), entry("two")];
    await mount();
    await act(async () => state.remove("entry-one"));
    expect(state.entries.map((e) => e.sessionId)).toEqual(["two"]);
  });
  it("counts unavailable items toward twenty even when filtered", async () => {
    saved = Array.from({ length: 20 }, (_, i) => ({
      ...entry(String(i)),
      lesson: null,
      unavailable: true,
    }));
    await mount();
    expect(screen.getByText(/20\/20 items/)).toBeTruthy();
    await act(async () => state.save("new", "centre-a"));
    expect(state.actionError).toMatch(/full/);
    expect(
      env.api.request.mock.calls.some(([p]) => p === "/shortlist/lessons/new"),
    ).toBe(false);
  });
  it("permits conversion at capacity", async () => {
    saved = Array.from({ length: 20 }, (_, i) => entry(String(i)));
    saved[0] = {
      ...saved[0]!,
      kind: "CENTRE",
      sessionId: null,
      lesson: null,
      savedLesson: null,
    };
    await mount();
    await act(async () => state.beginConversion(saved[0]!.entryId));
    await act(async () => state.save("new", "centre-a"));
    expect(state.entries).toHaveLength(20);
    expect(state.entries.some((e) => e.sessionId === "new")).toBe(true);
  });
  it("does not send a pending legacy conversion to another centre", async () => {
    saved = [
      {
        ...entry(),
        kind: "CENTRE",
        sessionId: null,
        lesson: null,
        savedLesson: null,
      },
    ];
    await mount();
    await act(async () => state.beginConversion(saved[0]!.entryId));
    await act(async () =>
      state.queue("new", "another-centre", "Another lesson"),
    );
    await act(async () => state.confirmCart());
    const call = env.api.request.mock.calls.find(
      ([p]) => p === "/shortlist/lesson-cart",
    )!;
    expect(JSON.parse(call[1].body).items[0].replaceEntryId).toBeUndefined();
  });
  it("retains saved historical details when a lesson becomes unavailable", async () => {
    saved = [{ ...entry(), lesson: null, unavailable: true }];
    await mount();
    expect(screen.getByText("Lesson no longer offered")).toBeTruthy();
    // The card's own lesson heading (the group heading also names the subject).
    expect(
      screen.getByRole("heading", { level: 3, name: /Mathematics/ }),
    ).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
  it("flags a changed lesson and offers its saved values", async () => {
    saved = [{ ...entry(), changed: true }];
    await mount();
    expect(screen.getByText("Lesson changed since saving")).toBeTruthy();
    expect(screen.getByText("Details when saved")).toBeTruthy();
  });
  it("requires two selected lessons and limits selection to four", async () => {
    saved = Array.from({ length: 5 }, (_, i) => entry(String(i)));
    await mount();
    await act(async () => {
      state.select("entry-0");
    });
    expect(screen.queryByRole("link", { name: /Compare lessons/ })).toBeNull();
    for (let i = 1; i < 4; i++)
      await act(async () => state.select(`entry-${i}`));
    await act(async () => state.select("entry-4"));
    expect(state.selected).toHaveLength(4);
    expect(state.actionError).toMatch(/at most four/);
  });
  it("requires the same subject and academic year for selected lessons", async () => {
    saved = [
      entry(),
      entry("two", "ENGLISH"),
      entry("three", "MATHEMATICS", "MONDAY", "P4"),
    ];
    await mount();
    await act(async () => state.select("entry-one"));
    await act(async () => state.select("entry-two"));
    await act(async () => state.select("entry-three"));
    expect(state.selected).toEqual(["entry-one"]);
    expect(state.actionError).toMatch(/same subject and academic year/);
  });
  it("prunes unavailable selections on refresh", async () => {
    saved = [entry(), entry("two")];
    await mount();
    await act(async () => state.select("entry-one"));
    saved[0] = { ...saved[0]!, lesson: null, unavailable: true };
    await act(async () => state.reload());
    expect(state.selected).toEqual([]);
  });
  it("preserves selections when display filters hide selected lessons", async () => {
    saved = [entry(), entry("two", "MATHEMATICS", "TUESDAY")];
    await mount();
    await act(async () => state.select("entry-one"));
    await act(async () => state.setDay("TUESDAY"));
    expect(state.selected).toEqual(["entry-one"]);
  });
  it("compares same-centre slots without preference or routing requests", async () => {
    saved = [entry(), entry("two", "MATHEMATICS", "TUESDAY")];
    await mount();
    await act(async () => state.select("entry-one"));
    await act(async () => state.select("entry-two"));
    fireEvent.click(screen.getByRole("link", { name: "Compare lessons (2)" }));
    await waitFor(() =>
      expect(
        screen.getByRole("region", { name: "Lesson comparison table" }),
      ).toBeTruthy(),
    );
    // Equal fees are summarised once rather than flagged on every column.
    expect(screen.getByText("S$30/hour at every centre")).toBeTruthy();
    expect(screen.queryByText("Lowest fee")).toBeNull();
    expect(
      env.api.request.mock.calls.every(
        ([p]) =>
          p === "/children" ||
          p === "/shortlist/lessons" ||
          p === "/shortlist/compare-lessons",
      ),
    ).toBe(true);
  });
  it("retains selection and supports retry after a comparison failure", async () => {
    saved = [entry(), entry("two")];
    await mount();
    await act(async () => state.select("entry-one"));
    await act(async () => state.select("entry-two"));
    env.api.request.mockRejectedValueOnce(new Error("Comparison unavailable"));
    await act(async () => state.compare());
    expect(state.comparisonError).toBe("Comparison unavailable");
    expect(state.selected).toHaveLength(2);
    await act(async () => state.compare());
    expect(state.comparison?.columns).toHaveLength(2);
  });
  it("keeps confirmed membership if a following refresh fails", async () => {
    await mount();
    env.api.request.mockImplementationOnce(async () => {
      failRead = true;
      return { entry: entry("new"), converted: false };
    });
    await act(async () => state.save("new", "centre-a"));
    expect(state.entries[0]?.sessionId).toBe("new");
    expect(state.error).toMatch(/Read failed/);
  });
  it("retains drafts after a failed save", async () => {
    await mount();
    await act(async () => state.setNote("new", "Ask about trial"));
    failWrite = true;
    await act(async () => state.save("new", "centre-a"));
    expect(state.notes.new).toBe("Ask about trial");
    expect(state.entries).toHaveLength(0);
  });
  it("clears private entries, notes and selections on account switch", async () => {
    saved = [entry()];
    const tree = await mount();
    await act(async () => state.setNote("new", "private"));
    await act(async () => state.select("entry-one"));
    saved = [];
    env.captureTravelContext.mockReset();
    await act(async () => {
      state.queue("new", "centre-a", "Private lesson");
      state.setCartChildIds(["alex"]);
    });
    env.account = { account_id: "parent-b", role: "PARENT", status: "ACTIVE" };
    tree.rerender(<Tree />);
    await waitFor(() => expect(state.loaded).toBe(true));
    expect(state.entries).toEqual([]);
    expect(state.notes).toEqual({});
    expect(state.selected).toEqual([]);
    expect(state.cart).toEqual([]);
    expect(state.cartChildIds).toEqual([]);
  });
  it("keeps notes off browser storage", async () => {
    await mount();
    await act(async () => state.setNote("new", "private"));
    const write = vi.spyOn(Storage.prototype, "setItem");
    await act(async () => state.setNote("new", "private again"));
    expect(write).not.toHaveBeenCalled();
    write.mockRestore();
  });
  it("loads successfully with the application's StrictMode effect replay", async () => {
    saved = [entry()];
    render(
      <StrictMode>
        <Tree />
      </StrictMode>,
    );
    await waitFor(() => expect(state.loaded).toBe(true));
    expect(state.entries).toHaveLength(1);
    expect(state.loading).toBe(false);
  });
  it("prunes selections that no longer share a subject/year after refresh", async () => {
    saved = [entry(), entry("two")];
    await mount();
    await act(async () => {
      state.select("entry-one");
      state.select("entry-two");
    });
    saved[1] = entry("two", "ENGLISH");
    await act(async () => state.reload());
    expect(state.selected).toEqual(["entry-one"]);
    expect(state.message).toMatch(/selection updated/);
  });
  it("guards rapid selection updates before React commits", async () => {
    saved = Array.from({ length: 5 }, (_, i) => entry(String(i)));
    await mount();
    await act(async () => {
      for (let i = 0; i < 5; i++) state.select(`entry-${i}`);
    });
    expect(state.selected).toHaveLength(4);
  });
  it("ignores a late comparison after selection changes", async () => {
    saved = [entry(), entry("two"), entry("three")];
    await mount();
    await act(async () => {
      state.select("entry-one");
      state.select("entry-two");
    });
    let finish!: (value: unknown) => void;
    env.api.request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    let request!: Promise<void>;
    await act(async () => {
      request = state.compare();
    });
    await act(async () => state.select("entry-three"));
    await act(async () => {
      finish({
        columns: [],
        capturedAt: new Date().toISOString(),
        highlights: { lowestFee: [] },
      });
      await request;
    });
    expect(state.comparison).toBeNull();
    expect(state.comparing).toBe(false);
  });
  it("ignores a late read after switching accounts", async () => {
    saved = [entry()];
    const tree = await mount();
    let finish!: (value: unknown) => void;
    env.api.request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    let pending!: Promise<void>;
    await act(async () => {
      pending = state.reload();
    });
    saved = [];
    env.captureTravelContext.mockReset();
    env.account = { account_id: "parent-b", role: "PARENT", status: "ACTIVE" };
    tree.rerender(<Tree />);
    await waitFor(() => expect(state.loaded).toBe(true));
    await act(async () => {
      finish({ entries: [entry("private-from-parent-a")] });
      await pending;
    });
    expect(state.entries).toEqual([]);
    expect(state.notes).toEqual({});
  });
  it("ignores a successful write response after logout", async () => {
    const tree = await mount();
    let finish!: (value: unknown) => void;
    env.api.request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    let pending!: Promise<void>;
    await act(async () => {
      pending = state.save("new", "centre-a");
    });
    env.account = null;
    tree.rerender(<Tree />);
    await act(async () => {
      finish({ entry: entry("new"), converted: false });
      await pending;
    });
    expect(state.entries).toEqual([]);
    expect(state.loaded).toBe(false);
  });
  it("does not restore a stale comparison while removal is pending", async () => {
    saved = [entry(), entry("two")];
    await mount();
    await act(async () => {
      state.select("entry-one");
      state.select("entry-two");
    });
    let finish!: (value: unknown) => void;
    env.api.request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    let comparing!: Promise<void>;
    await act(async () => {
      comparing = state.compare();
    });
    let remove!: (value: unknown) => void;
    env.api.request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          remove = resolve;
        }),
    );
    let removing!: Promise<void>;
    await act(async () => {
      removing = state.remove("entry-one");
    });
    await act(async () => {
      finish({
        columns: [],
        capturedAt: new Date().toISOString(),
        highlights: { lowestFee: [] },
      });
      await comparing;
    });
    expect(state.comparison).toBeNull();
    saved = [entry("two")];
    await act(async () => {
      remove({ removed: true });
      await removing;
    });
    expect(state.selected).toEqual(["entry-two"]);
  });
  it("guards repeated save clicks and clears only the confirmed note", async () => {
    await mount();
    await act(async () => {
      state.setNote("new", "Trial question");
      state.setNote("other", "Keep me");
    });
    let finish!: (value: unknown) => void;
    env.api.request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    let pending!: Promise<void>;
    await act(async () => {
      pending = state.save("new", "centre-a");
      void state.save("new", "centre-a");
    });
    expect(
      env.api.request.mock.calls.filter(
        ([p]) => p === "/shortlist/lessons/new",
      ),
    ).toHaveLength(1);
    saved = [entry("new")];
    await act(async () => {
      finish({ entry: entry("new"), converted: false });
      await pending;
    });
    expect(state.notes.new).toBeUndefined();
    expect(state.notes.other).toBe("Keep me");
  });
  it("converts to an existing saved slot instead of removing that lesson", async () => {
    const old = {
      ...entry("legacy"),
      kind: "CENTRE" as const,
      sessionId: null,
      lesson: null,
      savedLesson: null,
    };
    saved = [old, entry("new")];
    await mount();
    fireEvent.click(screen.getByRole("link", { name: "Choose a lesson" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Add lesson" })).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Add lesson" }));
    await act(async () => state.confirmCart());
    await waitFor(() => expect(state.entries).toHaveLength(1));
    expect(state.entries[0]?.entryId).toBe(old.entryId);
    expect(state.entries[0]?.sessionId).toBe("new");
    expect(
      env.api.request.mock.calls.some(([p]) =>
        p.startsWith("/shortlist/entries/"),
      ),
    ).toBe(false);
  });
  it("clears stale comparisons immediately when saved lessons are refreshed", async () => {
    saved = [entry(), entry("two")];
    await mount();
    await act(async () => {
      state.select("entry-one");
      state.select("entry-two");
    });
    await act(async () => state.compare());
    expect(state.comparison).not.toBeNull();
    let finish!: (value: unknown) => void;
    env.api.request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    let pending!: Promise<void>;
    await act(async () => {
      pending = state.reload();
    });
    expect(state.comparison).toBeNull();
    expect(state.loading).toBe(true);
    await act(async () => {
      finish({ entries: structuredClone(saved) });
      await pending;
    });
    expect(state.selected).toHaveLength(2);
  });
  it("requires Parent access before requesting private lesson entries", async () => {
    env.account = {
      account_id: "centre-owner",
      role: "TUITION_CENTRE",
      status: "ACTIVE",
    };
    render(<Tree />);
    await act(async () => {});
    expect(state.entries).toEqual([]);
    expect(env.api.request).not.toHaveBeenCalled();
  });
});

describe("Shortlist organised for comparing", () => {
  it("groups lessons by subject and year and compares a whole group in one step", async () => {
    saved = [
      entry(),
      entry("two", "MATHEMATICS", "TUESDAY"),
      entry("three", "ENGLISH"),
    ];
    await mount();
    expect(screen.getByRole("region", { name: "English · P3" })).toBeTruthy();
    const maths = screen.getByRole("region", { name: "Mathematics · P3" });
    expect(maths.textContent).toContain("2 lessons");
    expect(screen.getByText(/Save another to compare/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Compare these 2" }));
    expect(state.selected).toEqual(["entry-one", "entry-two"]);
    expect(
      await screen.findByRole("region", { name: "Lesson comparison table" }),
    ).toBeTruthy();
  });
  it("greys out lessons that cannot join the comparison and shows a compare tray", async () => {
    saved = [
      entry(),
      entry("two", "MATHEMATICS", "TUESDAY"),
      entry("three", "ENGLISH"),
    ];
    await mount();
    const boxes = screen.getAllByRole("checkbox") as HTMLInputElement[];
    expect(boxes).toHaveLength(3);
    act(() => state.select("entry-one"));
    expect(
      screen.getByText(
        "Can only be compared with other Mathematics P3 lessons",
      ),
    ).toBeTruthy();
    const english = screen.getByRole("region", { name: "English · P3" });
    expect(english.querySelector("article")!.className).toContain(
      "compare-incompatible",
    );
    expect(
      (english.querySelector("input[type=checkbox]") as HTMLInputElement)
        .disabled,
    ).toBe(true);
    const tray = screen.getByRole("complementary", {
      name: "Lessons to compare",
    });
    expect(tray.textContent).toContain("Mathematics · P3 · 1 of 4");
    expect(tray.textContent).toContain("Choose at least one more lesson");
    expect(screen.queryByRole("link", { name: /Compare lessons/ })).toBeNull();
    act(() => state.select("entry-two"));
    expect(
      screen.getByRole("link", { name: "Compare lessons (2)" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(state.selected).toEqual([]);
    expect(
      screen.queryByRole("complementary", { name: "Lessons to compare" }),
    ).toBeNull();
  });
});
describe("Historical travel in lesson comparison", () => {
  const travel = (address = "Home", longitude = 103.85) => ({
    capturedAt: "2026-10-20T06:00:00Z",
    origin: { address, latitude: 1.33, longitude },
    mode: "BUS" as const,
    departureTime: "14:00",
    estimate: {
      requestedAt: "2026-10-20T05:59:00Z",
      providerMinutes: 20,
      bufferMinutes: 10,
      effectiveMinutes: 30,
      timingBasis: "DEPARTURE_TIMETABLE" as const,
      readyAt: "2026-10-27T06:00:00Z",
    },
  });
  function history(e: LessonEntry, t = travel()) {
    e.foundContexts = [
      {
        id: "context",
        capturedAt: t.capturedAt,
        snapshot: { source: "DETAILS", travelContext: t },
      },
    ];
    return e;
  }
  it("keeps queued origin/time through preference changes and atomic confirmation", async () => {
    env.captureTravelContext.mockReturnValue(travel());
    await mount();
    act(() => state.queue("one", "centre-a", "First lesson"));
    env.captureTravelContext.mockReturnValue(travel("School", 103.9));
    act(() => state.queue("two", "centre-a", "Second lesson"));
    await act(async () => state.confirmCart());
    const write = env.api.request.mock.calls.find(
      ([path]) => path === "/shortlist/lesson-cart",
    )!;
    const items = JSON.parse(write[1].body).items;
    expect(items[0].travelContext.origin.address).toBe("Home");
    expect(items[1].travelContext.origin.address).toBe("School");
    expect(state.entries[0]!.foundContexts[0]!.snapshot).toMatchObject({
      travelContext: { departureTime: "14:00", origin: { address: "Home" } },
    });
  });
  it("groups saved journeys by starting place and marks lessons not checked from there", async () => {
    saved = [
      history(entry("one")),
      history(entry("two"), travel("School", 103.9)),
    ];
    await mount();
    act(() => {
      state.select("entry-one");
      state.select("entry-two");
    });
    env.api.request.mockClear();
    fireEvent.click(screen.getByText("Compare route"));
    expect(
      await screen.findByRole("rowheader", { name: "From Home" }),
    ).toBeTruthy();
    expect(screen.getByRole("rowheader", { name: "From School" })).toBeTruthy();
    expect(screen.getAllByText("Not checked from here")).toHaveLength(2);
    expect(screen.getAllByText("About 20 min by bus")).toHaveLength(2);
    // Older saves recorded the time the parent entered.
    expect(screen.getAllByText("Ready to leave 2:00 PM")).toHaveLength(2);
    expect(screen.getByText(/Save this journey too/)).toBeTruthy();
    expect(screen.queryByText(/different origin locations/)).toBeNull();
    expect(screen.queryByText("Quickest")).toBeNull();
    expect(screen.queryByRole("combobox", { name: "For child" })).toBeNull();
    expect(
      env.api.request.mock.calls.every(
        ([p]) => p === "/shortlist/compare-lessons",
      ),
    ).toBe(true);
  });
  it("treats the same coordinates as one starting place, flags the quickest, and shows lessons with no journey", async () => {
    const slower = travel("Home postal label");
    slower.estimate.providerMinutes = 35;
    slower.capturedAt = "2026-10-21T06:00:00Z";
    saved = [history(entry("one")), history(entry("two"), slower)];
    await mount();
    act(() => {
      state.select("entry-one");
      state.select("entry-two");
    });
    fireEvent.click(screen.getByText("Compare route"));
    // The row takes the most recent label for that place.
    expect(
      await screen.findByRole("rowheader", { name: "From Home postal label" }),
    ).toBeTruthy();
    expect(screen.queryByRole("rowheader", { name: "From Home" })).toBeNull();
    expect(screen.queryByText("Not checked from here")).toBeNull();
    expect(screen.getAllByText("Quickest")).toHaveLength(1);
    expect(screen.getByText("About 35 min by bus")).toBeTruthy();
    saved[1]!.foundContexts = [];
    await act(async () => state.reload());
    await act(async () => state.compare());
    expect(await screen.findByText("Not checked from here")).toBeTruthy();
    expect(screen.queryByText("Quickest")).toBeNull();
    saved[0]!.foundContexts = [];
    await act(async () => state.reload());
    await act(async () => state.compare());
    expect(await screen.findAllByText("No journey saved")).toHaveLength(2);
  });
  it("adds the journey from a new starting place to a saved lesson without touching its tags", async () => {
    const home = travel();
    const school = travel("School", 103.9);
    saved = [history(entry("new"), home)];
    saved[0]!.children = [{ childId: "alex", name: "Alex" }];
    await mount();
    env.captureTravelContext.mockReturnValue(home);
    expect(state.missingJourney("new", "centre-a")).toBeNull();
    env.captureTravelContext.mockReturnValue({ ...school, estimate: null });
    expect(state.missingJourney("new", "centre-a")).toBeNull();
    env.captureTravelContext.mockReturnValue(school);
    expect(state.missingJourney("new", "centre-a")).toEqual(school);
    fireEvent.click(screen.getByText("View centre lessons"));
    fireEvent.click(await screen.findByText("Save this journey too"));
    await waitFor(() =>
      expect(state.message).toBe("Journey from School added."),
    );
    const write = env.api.request.mock.calls.find(
      ([path]) => path === "/shortlist/lesson-cart",
    )!;
    expect(JSON.parse(write[1].body)).toEqual({
      items: [{ sessionId: "new", travelContext: school }],
      childIds: [],
    });
    expect(state.entries[0]!.foundContexts).toHaveLength(2);
    expect(state.entries[0]!.children).toEqual([
      { childId: "alex", name: "Alex" },
    ]);
    expect(state.missingJourney("new", "centre-a")).toBeNull();
    expect(screen.queryByText("Save this journey too")).toBeNull();
    expect(await screen.findByText(/✓ Journey from School added/)).toBeTruthy();
  });
  it("leads with the lowest fee and quickest journey, and lets a lesson be removed from the comparison", async () => {
    const pricier = entry("two", "MATHEMATICS", "TUESDAY");
    pricier.lesson = { ...pricier.lesson!, fee: 45 };
    pricier.centre = { ...pricier.centre!, name: "Second Centre" };
    const slower = travel();
    slower.estimate.providerMinutes = 35;
    saved = [history(entry()), history(pricier, slower)];
    await mount();
    act(() => {
      state.select("entry-one");
      state.select("entry-two");
    });
    fireEvent.click(screen.getByText("Compare route"));
    const summary = await screen.findByLabelText("Comparison summary");
    expect(summary.textContent).toContain("Lowest fee");
    expect(summary.textContent).toContain("Test Centre · S$30/hour");
    expect(summary.textContent).toContain("Quickest from Home");
    expect(summary.textContent).toContain("Test Centre · about 20 min");
    expect(screen.getAllByText("Lowest fee")).toHaveLength(2);
    expect(screen.getAllByText("Quickest")).toHaveLength(1);
    expect(screen.queryByText("Provider rating")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove Second Centre from comparison",
      }),
    );
    expect(state.selected).toEqual(["entry-one"]);
    expect(
      await screen.findByText(/Select two to four active lessons/),
    ).toBeTruthy();
  });
});
