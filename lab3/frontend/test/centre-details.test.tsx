import { StrictMode } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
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
import { displayTimestamp, openingHoursLines } from "../src/centreDetailsPresentation";
import type { Account, CentreDetails } from "../src/types";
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
    // Existing provider linkage must not cause the frontend to fetch provider data.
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
  approvalLabel: "Approved centre - registration reviewed",
  regionSource: "PUBLISHED",
  mapUrl: "https://www.google.com/maps/search/?api=1&query=Centre",
});
let local: CentreDetails;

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
  env.api.request.mockReset().mockImplementation(async (path: string) => {
    if (path === "/shortlist/lessons") return { entries: [] };
    if (path === "/children") return [];
    if (path.includes("includeProvider=false"))
      return path.includes("/b?") ? details("b") : local;
    throw new Error(`Unexpected test request ${path}`);
  });
});
afterEach(cleanup);

it("shows only local centre details and keeps the external Google Maps link", async () => {
  render(<Harness />);
  await screen.findByRole("heading", { name: "Centre a" });
  expect(screen.getByText("61234567")).toBeTruthy();
  expect(screen.getByText("Weekdays 2–9 pm")).toBeTruthy();
  expect(screen.getByText("A welcoming neighbourhood tuition centre.")).toBeTruthy();
  expect(screen.queryByText("Provider information")).toBeNull();
  expect(screen.queryByText(/Google Places|reviews|provider details/i)).toBeNull();
  const mapsLink = screen.getByRole("link", { name: "Open in Google Maps" });
  expect(mapsLink.getAttribute("target")).toBe("_blank");
  expect(mapsLink.getAttribute("href")).toContain("google.com/maps/search");
  expect(
    env.api.request.mock.calls.some(([path]) =>
      /provider-details|\/centres\/places\//.test(path),
    ),
  ).toBe(false);
});

it("shows the local description above contacts and an empty-description placeholder", async () => {
  render(<Harness />);
  const description = await screen.findByText(
    "A welcoming neighbourhood tuition centre.",
  );
  const telephone = screen.getByRole("heading", { name: "Telephone" });
  expect(
    description.compareDocumentPosition(telephone) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  cleanup();
  local = details();
  local.centre.description = "";
  render(<Harness />);
  await screen.findByText("No description provided yet.");
});

it("retries a failed local centre read without requesting provider data", async () => {
  const implementation = env.api.request.getMockImplementation()!;
  let fail = true;
  env.api.request.mockImplementation((path: string) =>
    path.includes("includeProvider=false") && fail
      ? Promise.reject(new Error("offline"))
      : implementation(path),
  );
  render(<Harness />);
  await screen.findByRole("button", { name: "Retry centre information" });
  fail = false;
  fireEvent.click(
    screen.getByRole("button", { name: "Retry centre information" }),
  );
  await screen.findByRole("heading", { name: "Centre a" });
  expect(
    env.api.request.mock.calls.some(([path]) => path.endsWith("provider-details")),
  ).toBe(false);
});

it("guides guests and inactive users while keeping lesson and messaging restrictions", async () => {
  env.account = null;
  const first = render(<Harness />);
  await screen.findByRole("heading", { name: "Centre a" });
  expect(
    screen.getByRole("link", { name: "Log in to message centre" }),
  ).toBeTruthy();
  expect(
    screen.getAllByRole("link", { name: "Log in to save this lesson" }).length,
  ).toBe(2);
  first.unmount();
  env.account = { ...parent, status: "SUSPENDED" };
  const second = render(<Harness />);
  await screen.findByRole("heading", { name: "Centre a" });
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
  await screen.findByRole("heading", { name: "Centre a" });
  expect(screen.getByText(/In-app messaging is unavailable/)).toBeTruthy();
  expect(screen.getAllByRole("button", { name: "Add lesson" }).length).toBe(2);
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
  expect(screen.getByLabelText("Cart state").textContent).toBe("math");
});

it("retains local display helpers without accepting arbitrary object internals", () => {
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
});
