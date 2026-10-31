import { StrictMode } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  act,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { DetailsPage } from "../src/pages/DetailsPage";
import { ConversationProvider } from "../src/contexts/ConversationContext";
import {
  LessonShortlistProvider,
  useLessonShortlist,
} from "../src/contexts/LessonShortlistContext";
import { ApiError } from "../src/api";
import {
  attributionItems,
  displayTimestamp,
  openingHoursLines,
} from "../src/centreDetailsPresentation";
import type {
  Account,
  CentreDetails,
  CentreProviderDetails,
  PlacesSnapshot,
} from "../src/types";
import { matchingFixture } from "../dev-preview/matching.fixture";
const env = vi.hoisted(() => ({
  account: null as Account | null,
  loading: false,
  api: { request: vi.fn() },
}));
vi.mock("../src/contexts/AuthContext", () => ({ useAuth: () => env }));
vi.mock("../src/contexts/PreferenceContext", () => ({
  usePreferences: () => ({ captureTravelContext: () => undefined }),
}));
const parent = {
  account_id: "parent",
  role: "PARENT",
  status: "ACTIVE",
} as Account;
const snapshot: PlacesSnapshot = {
  placeId: "linked",
  name: "Provider centre",
  address: "Provider address",
  coordinate: null,
  rating: 4.3,
  reviewCount: 0,
  phone: "62345678",
  openingHours: ["Monday: 2–9 pm"],
  postalCode: null,
  source: "Google Places",
  retrievedAt: "2026-10-25T01:00:00Z",
  attributions: [
    { provider: "Credit provider", providerUri: "https://example.org/credit" },
    { provider: "Unsafe credit", providerUri: "javascript:alert(1)" },
  ],
};
const details = (id = "a"): CentreDetails => ({
  centre: {
    ...matchingFixture().matches[0]!.centre,
    centre_id: id,
    name: `Centre ${id}`,
    description: "A welcoming neighbourhood tuition centre.",
    phone_number: "61234567",
    opening_hours: { notes: "Weekdays 2–9 pm" },
    updated_at: "2026-10-25T01:00:00Z",
    published_at: "2026-10-20T01:00:00Z",
    place_id: "linked",
    sessions: [
      {
        ...matchingFixture().matches[0]!.centre.sessions[0]!,
        session_id: "math",
        centre_id: id,
      },
      {
        ...matchingFixture().matches[0]!.centre.sessions[0]!,
        session_id: "english",
        centre_id: id,
        subject: "ENGLISH",
      },
    ],
  },
  snapshot: null,
  providerState: "NOT_REQUESTED",
  approvalLabel: "Approved centre - registration reviewed",
  regionSource: "PUBLISHED",
  mapUrl: "https://www.google.com/maps/search/?api=1&query=Centre",
});
let local: CentreDetails;
let provider: () => Promise<CentreProviderDetails>;
function CartProbe() {
  const s = useLessonShortlist();
  return (
    <output aria-label="Cart state">
      {s.cart.map((i) => i.sessionId).join(",")}
    </output>
  );
}
function Harness({ path = "/centres/a" }: { path?: string }) {
  return (
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <LessonShortlistProvider>
          <ConversationProvider>
            <Link to="/centres/b">Other centre</Link>
            <CartProbe />
            <Routes>
              <Route path="/centres/:id" element={<DetailsPage />} />
              <Route path="/places/:placeId" element={<DetailsPage />} />
            </Routes>
          </ConversationProvider>
        </LessonShortlistProvider>
      </MemoryRouter>
    </StrictMode>
  );
}
beforeEach(() => {
  env.account = parent;
  local = details();
  provider = async () => ({
    snapshot,
    providerState: "AVAILABLE",
    retryAvailable: true,
  });
  env.api.request.mockReset().mockImplementation(async (path: string) => {
    if (path === "/shortlist/lessons") return { entries: [] };
    if (path === "/children") return [];
    if (path.endsWith("/provider-details")) return provider();
    if (path.startsWith("/centres/places/")) return snapshot;
    if (path.includes("includeProvider=false"))
      return path.includes("/b?") ? details("b") : local;
    throw new Error(`Unexpected test request ${path}`);
  });
});
afterEach(cleanup);
it("renders local information before a pending provider and preserves timetable filters/cart through retry", async () => {
  let finish!: (v: CentreProviderDetails) => void;
  provider = () =>
    new Promise((r) => {
      finish = r;
    });
  render(<Harness />);
  await screen.findByRole("heading", { name: "Centre a" });
  expect(screen.getByText("61234567")).toBeTruthy();
  expect(screen.getAllByText("4:00 PM–5:00 PM")).toHaveLength(2);
  expect(screen.getByText("Weekdays 2–9 pm")).toBeTruthy();
  expect(screen.getByText("Loading provider information…")).toBeTruthy();
  const initialLocalReads = env.api.request.mock.calls.filter(
    ([p]) => p === "/centres/a?includeProvider=false",
  ).length;
  fireEvent.click(
    (await screen.findAllByRole("button", { name: "Add lesson" }))[0]!,
  );
  expect(screen.getByLabelText("Cart state").textContent).toBe("math");
  fireEvent.change(screen.getByLabelText("Subject"), {
    target: { value: "ENGLISH" },
  });
  await act(async () =>
    finish({
      snapshot: null,
      providerState: "UNAVAILABLE",
      retryAvailable: true,
    }),
  );
  provider = async () => ({
    snapshot,
    providerState: "AVAILABLE",
    retryAvailable: true,
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Retry provider details" }),
  );
  await screen.findByText("0 reviews");
  expect((screen.getByLabelText("Subject") as HTMLSelectElement).value).toBe(
    "ENGLISH",
  );
  expect(screen.getByLabelText("Cart state").textContent).toBe("math");
  expect(
    env.api.request.mock.calls.filter(
      ([p]) => p === "/centres/a?includeProvider=false",
    ),
  ).toHaveLength(initialLocalReads);
  expect(
    env.api.request.mock.calls.some(([p]) => /matches|travel/.test(p)),
  ).toBe(false);
});
it("shows separately sourced contact/count/dates and safe attribution links without importing review text", async () => {
  render(<Harness />);
  await screen.findByText("0 reviews");
  expect(screen.getByText("62345678")).toBeTruthy();
  expect(screen.getByText("61234567")).toBeTruthy();
  expect(screen.getByText("Monday: 2–9 pm")).toBeTruthy();
  expect(screen.getByText("Google Maps")).toBeTruthy();
  expect(screen.getByText(/Retrieved:/).textContent).toContain("SGT");
  expect(screen.getByText(/Record updated:/).textContent).toContain("SGT");
  expect(
    screen.getByRole("link", { name: "Credit provider" }).getAttribute("href"),
  ).toBe("https://example.org/credit");
  expect(screen.queryByRole("link", { name: "Unsafe credit" })).toBeNull();
  expect(screen.getByText("Unsafe credit")).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: "Open in Google Maps" })
      .getAttribute("target"),
  ).toBe("_blank");
});
it("shows the local centre description before contact details and an empty placeholder", async () => {
  render(<Harness />);
  await screen.findByText("A welcoming neighbourhood tuition centre.");
  expect(
    screen
      .getByText("A welcoming neighbourhood tuition centre.")
      .compareDocumentPosition(
        screen.getByRole("heading", { name: "Telephone" }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  cleanup();
  local = details();
  local.centre.description = "";
  render(<Harness />);
  await screen.findByText("No description provided yet.");
});
it("retains the dated successful provider snapshot during loading and a failed refresh", async () => {
  render(<Harness />);
  await screen.findByText("0 reviews");
  let finish!: (v: CentreProviderDetails) => void;
  provider = () =>
    new Promise((r) => {
      finish = r;
    });
  fireEvent.click(
    screen.getByRole("button", { name: "Refresh provider details" }),
  );
  expect(screen.getByText("0 reviews")).toBeTruthy();
  expect(
    screen
      .getByRole("button", { name: "Loading provider details…" })
      .hasAttribute("disabled"),
  ).toBe(true);
  await act(async () =>
    finish({
      snapshot: null,
      providerState: "UNAVAILABLE",
      retryAvailable: true,
    }),
  );
  expect(screen.getByText("0 reviews")).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toContain("last retrieved");
  expect(screen.getByRole("heading", { name: "Centre a" })).toBeTruthy();
});
it("distinguishes absent linkage from configuration failure and absent provider fields", async () => {
  local.centre.place_id = null;
  const view = render(<Harness />);
  await screen.findByText(/No provider listing is linked/);
  expect(
    env.api.request.mock.calls.some(([p]) => p.endsWith("provider-details")),
  ).toBe(false);
  view.unmount();
  local.centre.place_id = "linked";
  provider = async () => ({
    snapshot: null,
    providerState: "NOT_CONFIGURED",
    retryAvailable: false,
  });
  const second = render(<Harness />);
  await screen.findByText(/not configured for this application/);
  expect(screen.queryByRole("button", { name: /provider details/ })).toBeNull();
  second.unmount();
  provider = async () => ({
    snapshot: {
      ...snapshot,
      phone: null,
      openingHours: [],
      rating: null,
      reviewCount: null,
    },
    providerState: "AVAILABLE",
    retryAvailable: true,
  });
  render(<Harness />);
  await screen.findByText("Review count unavailable");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getAllByText("Not supplied").length).toBe(2);
});
it("ignores a provider response after navigating to another centre", async () => {
  let old!: (v: CentreProviderDetails) => void;
  provider = () =>
    new Promise((r) => {
      old = r;
    });
  render(<Harness />);
  await screen.findByRole("heading", { name: "Centre a" });
  await waitFor(() => expect(old).toBeTruthy());
  provider = async () => ({
    snapshot: { ...snapshot, reviewCount: 12 },
    providerState: "AVAILABLE",
    retryAvailable: true,
  });
  fireEvent.click(screen.getByRole("link", { name: "Other centre" }));
  await screen.findByRole("heading", { name: "Centre b" });
  await screen.findByText("12 reviews");
  await act(async () =>
    old({
      snapshot: { ...snapshot, reviewCount: 999 },
      providerState: "AVAILABLE",
      retryAvailable: true,
    }),
  );
  expect(screen.queryByText("999 reviews")).toBeNull();
});
it("offers recoverable initial errors and clears content when publication disappears during provider retry", async () => {
  const impl = env.api.request.getMockImplementation()!;
  let fail = true;
  env.api.request.mockImplementation((path: string) =>
    path.includes("includeProvider") && fail
      ? Promise.reject(new Error("offline"))
      : impl(path),
  );
  render(<Harness />);
  await screen.findByRole("button", { name: "Retry centre information" });
  fail = false;
  fireEvent.click(
    screen.getByRole("button", { name: "Retry centre information" }),
  );
  await screen.findByText("0 reviews");
  provider = async () => {
    throw new ApiError(404, "CENTRE_NOT_FOUND", "Centre not found");
  };
  fireEvent.click(
    screen.getByRole("button", { name: "Refresh provider details" }),
  );
  await screen.findByRole("heading", {
    name: "Centre information unavailable",
  });
  expect(screen.queryByRole("heading", { name: "Centre a" })).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Retry centre information" }),
  ).toBeNull();
});
it("guides guests and other/inactive roles while preserving approval restrictions independently of saving", async () => {
  env.account = null;
  const first = render(<Harness />);
  await screen.findByText("0 reviews");
  expect(
    screen.getByRole("link", { name: "Log in to message centre" }),
  ).toBeTruthy();
  expect(
    screen.getAllByRole("link", { name: "Log in to save this lesson" }).length,
  ).toBe(2);
  first.unmount();
  env.account = { ...parent, status: "SUSPENDED" };
  const second = render(<Harness />);
  await screen.findByText("0 reviews");
  expect(screen.queryByRole("button", { name: "Message centre" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Add lesson" })).toBeNull();
  expect(
    screen.getByText("Saving lessons is available to active Parent accounts."),
  ).toBeTruthy();
  second.unmount();
  env.account = parent;
  local.centre.approved = false;
  local.approvalLabel = "Not approved on this platform";
  render(<Harness />);
  await screen.findByText("0 reviews");
  expect(screen.getByText(/In-app messaging is unavailable/)).toBeTruthy();
  expect(screen.getAllByRole("button", { name: "Add lesson" }).length).toBe(2);
});
it("recovers provider-only failures without fabricating local lessons or approval", async () => {
  const impl = env.api.request.getMockImplementation()!;
  let fail = true;
  env.api.request.mockImplementation((path: string) =>
    path.startsWith("/centres/places/")
      ? fail
        ? Promise.reject(new ApiError(503, "PLACES_UNAVAILABLE", "unavailable"))
        : Promise.resolve(snapshot)
      : impl(path),
  );
  render(<Harness path="/places/linked" />);
  await screen.findByRole("button", { name: "Retry provider details" });
  expect(screen.getByText(/no published lesson timetable/)).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: "Open in Google Maps" })
      .getAttribute("href"),
  ).toContain("query_place_id=linked");
  fail = false;
  fireEvent.click(
    screen.getByRole("button", { name: "Retry provider details" }),
  );
  await screen.findByText("0 reviews");
  expect(screen.queryByRole("button", { name: "Add lesson" })).toBeNull();
});
it("formats existing hours shapes safely and never renders arbitrary object internals", () => {
  expect(openingHoursLines({ notes: "Weekdays 2–9 pm" })).toEqual([
    "Weekdays 2–9 pm",
  ]);
  expect(
    openingHoursLines({ Monday: "Closed", Tuesday: { secret: "value" } }),
  ).toEqual(["Monday: Closed"]);
  expect(
    openingHoursLines({ weekdayDescriptions: ["Monday: Closed"] }),
  ).toEqual(["Monday: Closed"]);
  expect(openingHoursLines({ periods: [{ open: { hour: 9 } }] })).toEqual([]);
  expect(displayTimestamp("bad-date")).toBeNull();
  expect(
    attributionItems([
      { provider: "Unsafe", providerUri: "data:text/html,unsafe" },
    ]),
  ).toEqual([{ name: "Unsafe", url: null }]);
});

it("aborts obsolete API reads and clears provider loading when a refreshed local record has no linkage", async () => {
  let finish!: (v: CentreProviderDetails) => void;
  provider = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  const view = render(<Harness />);
  await screen.findByText("Loading provider information…");
  const originalApi = env.api;
  const impl = originalApi.request.getMockImplementation()!;
  local.centre.place_id = null;
  env.api = { request: vi.fn().mockImplementation(impl) };
  view.rerender(<Harness />);
  await screen.findByText(/No provider listing is linked/);
  expect(screen.queryByText("Loading provider information…")).toBeNull();
  await act(async () =>
    finish({ snapshot, providerState: "AVAILABLE", retryAvailable: true }),
  );
  expect(screen.queryByText("0 reviews")).toBeNull();
  env.api = originalApi;
});

it("clears a previously retrieved snapshot if the provider linkage is removed", async () => {
  render(<Harness />);
  await screen.findByText("0 reviews");
  provider = async () => ({
    snapshot: null,
    providerState: "NOT_LINKED",
    retryAvailable: false,
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Refresh provider details" }),
  );
  await screen.findByText(/No provider listing is linked/);
  expect(screen.queryByText("0 reviews")).toBeNull();
  expect(screen.getByRole("heading", { name: "Centre a" })).toBeTruthy();
});

it("retains queued lessons through timetable paging and filtering", async () => {
  const base = local.centre.sessions;
  local.centre.sessions = Array.from({ length: 12 }, (_, i) => ({
    ...base[i % 2]!,
    session_id: i === 0 ? "math" : `paged-${i}`,
  }));
  render(<Harness />);
  fireEvent.click(
    (await screen.findAllByRole("button", { name: "Add lesson" }))[0]!,
  );
  expect(screen.getByLabelText("Cart state").textContent).toBe("math");
  fireEvent.click(screen.getByRole("button", { name: "Next lesson page" }));
  expect(screen.getByText("Page 2 of 3")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "In selection ✓" })).toBeNull();
  expect(screen.getByLabelText("Cart state").textContent).toBe("math");
  fireEvent.change(screen.getByLabelText("Subject"), {
    target: { value: "ENGLISH" },
  });
  expect(screen.getByText("Page 1 of 2")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(screen.getByRole("button", { name: "In selection ✓" })).toBeTruthy();
});
