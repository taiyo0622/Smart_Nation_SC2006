import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import {
  CentreProvider,
  useCentres,
  type RegistrationRecord,
} from "../src/contexts/CentreContext";
import { CentreWorkspacePage } from "../src/pages/CentreWorkspacePage";
import { RegistrationReviewPage } from "../src/pages/RegistrationReviewPage";
import { CentreProfileSummary } from "../src/components/CentreProfileSummary";
import type { ProfileData } from "../../src/domain/validation";

const auth = vi.hoisted(() => ({
  account: {
    account_id: "owner",
    role: "TUITION_CENTRE",
    status: "ACTIVE",
  } as { account_id: string; role: string; status: string } | null,
  api: { request: vi.fn() },
}));
vi.mock("../src/contexts/AuthContext", () => ({ useAuth: () => auth }));
let state: ReturnType<typeof useCentres>;
function Probe() {
  state = useCentres();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <span data-testid="state">{state.centreId}</span>
      <span data-testid="path">{pathname}</span>
      <button onClick={() => navigate(-1)}>Browser back (test)</button>
    </>
  );
}
const profile: ProfileData = {
  name: "Synthetic Centre",
  businessIdentifier: "TEST-1",
  address: "Synthetic address",
  postalCode: "310008",
  latitude: 1.33,
  longitude: 103.85,
  contactEmail: "test@example.invalid",
  phoneNumber: "61234567",
  region: "CENTRAL",
  offerings: [
    {
      subject: "MATHEMATICS",
      level: "P3",
      tutoringType: "GROUP",
      hourlyRate: 35,
      feeComments: "Minimum 2 hours per lesson",
    },
  ],
  levelsOffered: ["P3"],
  subjectsOffered: ["MATHEMATICS"],
  sessions: [
    {
      day: "MONDAY",
      startTime: "16:00",
      endTime: "17:00",
      level: "P3",
      subject: "MATHEMATICS",
      tutoringType: "GROUP",
    },
  ],
};
const registration = (
  status: RegistrationRecord["status"] = "PENDING",
): RegistrationRecord => ({
  registration_id: "registration-one",
  centre_id: "centre-one",
  applicant_account_id: "owner",
  application_type: "NEW_CENTRE",
  status,
  version: 3,
  submitted_profile: profile,
  representative_name: "Representative",
  authority_evidence: "Synthetic authority evidence",
  decision_reason: status === "DENIED" ? "Provide clearer evidence" : null,
  submitted_at: "2026-10-14T00:00:00Z",
  decided_at: null,
});
let workspace: { centres: unknown[]; registrations: RegistrationRecord[] };
beforeEach(() => {
  auth.account = {
    account_id: "owner",
    role: "TUITION_CENTRE",
    status: "ACTIVE",
  };
  workspace = { centres: [], registrations: [] };
  auth.api.request.mockReset().mockImplementation(async (path: string) => {
    if (path === "/workspace") return workspace;
    if (path.startsWith("/admin/registrations?")) return [registration()];
    if (path.endsWith("/registrations/registration-one"))
      return {
        registration: registration(),
        history: [registration("DENIED"), registration()],
      };
    return { centre_id: "centre-one" };
  });
});
afterEach(cleanup);
function mount(admin = false, initialPath = "/") {
  if (admin)
    auth.account = {
      account_id: "admin",
      role: "SYSTEM_ADMIN",
      status: "ACTIVE",
    };
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <CentreProvider>
        <Probe />
        {admin ? <RegistrationReviewPage /> : <CentreWorkspacePage />}
      </CentreProvider>
    </MemoryRouter>,
  );
}
async function loaded() {
  await waitFor(() => expect(state.loading).toBe(false));
}
async function complete() {
  await act(async () => {
    state.setDraft(profile);
    state.setRepresentative("Representative");
    state.setEvidence("Synthetic authority evidence");
  });
}
async function completeDetails() {
  await complete();
  act(() =>
    state.setDraft({
      ...profile,
      offerings: [],
      sessions: [],
      levelsOffered: [],
      subjectsOffered: [],
    }),
  );
}
function openLessonEditor() {
  const add = screen.queryByRole("button", {
    name: "Add offered lessons",
  });
  if (add) fireEvent.click(add);
  else if (!screen.queryByRole("combobox", { name: "Subject" }))
    fireEvent.click(
      screen.getByText("Add offered lesson", { selector: "summary" }),
    );
}
function chooseLesson(subject = "MATHEMATICS", year = "P3") {
  openLessonEditor();
  fireEvent.change(screen.getByRole("combobox", { name: "Academic level" }), {
    target: { value: year },
  });
  fireEvent.change(screen.getByRole("combobox", { name: "Subject" }), {
    target: { value: subject },
  });
}

function centre(approved = true, lessons: Partial<ProfileData> = profile) {
  return {
    centre_id: "centre-one",
    owner_account_id: "owner",
    current_approved_registration_id: "registration-one",
    name: profile.name,
    business_identifier: profile.businessIdentifier,
    address: profile.address,
    postal_code: profile.postalCode,
    latitude: profile.latitude,
    longitude: profile.longitude,
    region: profile.region,
    contact_email: profile.contactEmail,
    phone_number: profile.phoneNumber,
    place_id: null,
    fee_per_month: null,
    levels_offered: [],
    subjects_offered: [],
    sessions: [],
    approved,
    is_public: false,
    offerings: [],
    profile_data: {
      ...profile,
      ...lessons,
      offerings: lessons.offerings ?? [],
      sessions: lessons.sessions ?? [],
    },
  };
}
async function mountLessons(lessons: Partial<ProfileData> = profile) {
  workspace.centres = [centre(true, lessons)];
  workspace.registrations = [registration("APPROVED")];
  mount(false, "/workspace/lessons?centre=centre-one");
  await loaded();
  await waitFor(() => expect(state.lessonMode).toBe(true));
}

const writes = () =>
  auth.api.request.mock.calls.filter(([, options]) => options?.method);

async function mountCorrection() {
  workspace.centres = [
    {
      ...centre(false),
      profile_data: { ...profile, name: "Unsubmitted private name" },
    },
  ];
  workspace.registrations = [registration("DENIED")];
  mount(false, "/workspace/register/details");
  await loaded();
  fireEvent.change(
    screen.getByRole("combobox", { name: "Registration to submit" }),
    { target: { value: "registration-one" } },
  );
}

describe("T13 rejected-registration correction", () => {
  it("cancels a correction without writing or changing the previous submission", async () => {
    await mountCorrection();
    const previous = structuredClone(workspace.registrations);
    fireEvent.click(screen.getByRole("button", { name: "Cancel editing" }));
    expect(screen.getByTestId("path").textContent).toBe("/workspace/status");
    expect(state.correction).toBeNull();
    expect(workspace.registrations).toEqual(previous);
    expect(writes()).toHaveLength(0);
  });
  it("validates corrected input before any staging write", async () => {
    await mountCorrection();
    fireEvent.change(screen.getByLabelText("Centre name"), {
      target: { value: "" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Resubmit registration" }),
    );
    expect(state.fields.name).toBeTruthy();
    expect(writes()).toHaveLength(0);
    fireEvent.change(screen.getByLabelText("Centre name"), {
      target: { value: "Valid correction" },
    });
    expect(state.fields.name).toBeUndefined();
  });
  it("prefills immutable submitted details/authority, not the old private buffer", async () => {
    await mountCorrection();
    expect(state.centreId).toBe("centre-one");
    expect(state.draft.name).toBe(profile.name);
    expect(state.representative).toBe("Representative");
    expect(state.evidence).toBe("Synthetic authority evidence");
    expect(state.addressQuery).toBe(profile.address);
    expect(state.draft).not.toHaveProperty("offerings");
    expect(
      screen.getByRole("note", { name: "Previous decision" }).textContent,
    ).toContain("Provide clearer evidence");
    fireEvent.change(screen.getByLabelText("Centre name"), {
      target: { value: "Corrected name" },
    });
    expect(workspace.registrations[0]?.submitted_profile.name).toBe(
      profile.name,
    );
    expect(screen.queryByRole("button", { name: /Save private/ })).toBeNull();
    expect(screen.queryByText("Your details drafts")).toBeNull();
  });
  it("offers only latest rejected versions and excludes pending, approved, foreign or missing centres", async () => {
    const good = registration("DENIED");
    workspace.centres = [
      centre(false),
      ...["approved", "pending", "foreign"].map((id) => ({
        ...centre(false),
        centre_id: id,
        owner_account_id: id === "foreign" ? "someone-else" : "owner",
      })),
    ];
    workspace.registrations = [
      good,
      { ...good, registration_id: "old", version: 1 },
      {
        ...good,
        centre_id: "approved",
        registration_id: "old-denied",
        version: 1,
      },
      {
        ...registration("APPROVED"),
        centre_id: "approved",
        registration_id: "latest-approved",
        version: 4,
      },
      {
        ...good,
        centre_id: "pending",
        registration_id: "pending-denied",
        version: 5,
      },
      {
        ...registration(),
        centre_id: "pending",
        registration_id: "still-pending",
        version: 4,
      },
      { ...good, centre_id: "foreign", registration_id: "foreign-denied" },
      { ...good, centre_id: "missing", registration_id: "missing-denied" },
    ];
    mount(false, "/workspace/register/details");
    await loaded();
    expect(state.rejectedRegistrations.map((r) => r.registration_id)).toEqual([
      "registration-one",
    ]);
    const options = screen.getByRole("combobox", {
      name: "Registration to submit",
    }) as HTMLSelectElement;
    expect([...options.options].map((o) => o.value)).toEqual([
      "NEW",
      "registration-one",
    ]);
  });
  it("resubmits the same centre and shows the new server version alongside unchanged history", async () => {
    await mountCorrection();
    const old = structuredClone(workspace.registrations[0]);
    auth.api.request.mockImplementation(async (path: string) => {
      if (path === "/workspace") return workspace;
      if (path === "/workspace/centre-one/submit") {
        workspace.registrations = [
          { ...registration(), version: 4, registration_id: "new-version" },
          workspace.registrations[0]!,
        ];
      }
      return { centre_id: "centre-one" };
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Resubmit registration" }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("path").textContent).toBe("/workspace/status"),
    );
    expect(writes().map(([path]) => path)).toEqual([
      "/workspace/centre-one/draft",
      "/workspace/centre-one/submit",
    ]);
    expect(workspace.registrations[1]).toEqual(old);
    expect(screen.getAllByText("Pending").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Rejected").length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("button", { name: "Resubmit registration" }),
    ).toBeNull();
  });
  it("starts a genuinely empty new form when New registration is chosen", async () => {
    await mountCorrection();
    fireEvent.change(
      screen.getByRole("combobox", { name: "Registration to submit" }),
      { target: { value: "NEW" } },
    );
    expect(state.correction).toBeNull();
    expect(state.centreId).toBe("");
    expect(state.draft).toEqual({});
    expect(state.representative).toBe("");
    expect(
      screen.queryByRole("note", { name: "Previous decision" }),
    ).toBeNull();
    expect(writes()).toHaveLength(0);
  });
  it("retains corrections on submission failure and retries without creating another centre", async () => {
    await mountCorrection();
    let attempts = 0;
    auth.api.request.mockImplementation(async (path: string) => {
      if (path === "/workspace") return workspace;
      if (path.endsWith("/submit") && ++attempts === 1)
        throw new Error("Submission failed; retry");
      return { centre_id: "centre-one" };
    });
    fireEvent.change(screen.getByLabelText("Centre name"), {
      target: { value: "Corrected name" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Resubmit registration" }),
    );
    await waitFor(() => expect(state.error).toBe("Submission failed; retry"));
    expect(state.draft.name).toBe("Corrected name");
    expect(state.correction?.registration_id).toBe("registration-one");
    fireEvent.click(
      screen.getByRole("button", { name: "Resubmit registration" }),
    );
    await waitFor(() => expect(attempts).toBe(2));
    expect(writes().some(([path]) => path === "/workspace/drafts")).toBe(false);
  });
  it("blocks refreshed ineligible applications without throwing away typed corrections", async () => {
    await mountCorrection();
    fireEvent.change(screen.getByLabelText("Centre name"), {
      target: { value: "Retained correction" },
    });
    workspace = {
      ...workspace,
      registrations: [
        { ...registration(), registration_id: "new-pending", version: 4 },
        registration("DENIED"),
      ],
    };
    await act(async () => state.reload());
    expect(
      (
        screen.getByRole("button", {
          name: "Resubmit registration",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    await act(async () => expect(await state.save(true)).toBe(false));
    expect(state.draft.name).toBe("Retained correction");
    expect(state.error).toContain("can no longer be resubmitted");
    expect(writes()).toHaveLength(0);
  });
  it("shows the honest fallback when a historical rejection has no reason", async () => {
    await mountCorrection();
    act(() => {
      state.begin();
    });
    workspace = {
      ...workspace,
      registrations: [{ ...registration("DENIED"), decision_reason: null }],
    };
    await act(async () => state.reload());
    act(() => {
      state.startCorrection("registration-one");
    });
    expect(
      screen.getByRole("note", { name: "Previous decision" }).textContent,
    ).toContain("No reason provided");
  });
});

/** Synthetic source deliberately has a conflicting private draft. Imports must
 * read only its published values and strip persistent Session identifiers. */
function importSource() {
  return {
    ...centre(true),
    centre_id: "centre-source",
    name: "Source studio",
    is_public: true,
    offerings: [
      {
        ...profile.offerings![0]!,
        subject: "ENGLISH" as const,
        hourlyRate: 90,
      },
    ],
    sessions: [
      {
        session_id: "source-session",
        centre_id: "centre-source",
        day: "TUESDAY",
        start_time: "10:00:00",
        end_time: "12:00:00",
        subject: "ENGLISH",
        level: "P3",
        tutoring_type: "GROUP",
      },
    ],
    profile_data: {
      ...profile,
      offerings: [{ ...profile.offerings![0]!, hourlyRate: 999 }],
    },
  };
}
async function openImport() {
  await mountLessons(profile);
  workspace.centres.push(importSource());
  await act(async () => state.reload());
  fireEvent.click(screen.getByRole("link", { name: "Import lessons" }));
  fireEvent.change(
    screen.getByRole("combobox", { name: "Import from centre" }),
    { target: { value: "centre-source" } },
  );
}

describe("Approved centre management revision 3.3", () => {
  it("retains published Session IDs when reopening an older lesson draft without IDs", async () => {
    const sessionId = "11111111-1111-4111-8111-111111111111";
    const published = {
      ...centre(true),
      is_public: true,
      sessions: [
        {
          session_id: sessionId,
          centre_id: "centre-one",
          day: "MONDAY",
          start_time: "16:00:00",
          end_time: "17:00:00",
          subject: "MATHEMATICS",
          level: "P3",
          tutoring_type: "GROUP",
        },
      ],
    };
    workspace.centres = [published];
    workspace.registrations = [registration("APPROVED")];
    mount(false, "/workspace/lessons?centre=centre-one");
    await loaded();
    await waitFor(() => expect(state.lessonMode).toBe(true));
    expect(state.draft.sessions?.[0]?.sessionId).toBe(sessionId);
    fireEvent.click(
      screen.getByRole("button", { name: "Edit Mathematics P3 Group" }),
    );
    fireEvent.change(screen.getByLabelText("Start time"), {
      target: { value: "15:30" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save lesson" }));
    expect(state.draft.sessions?.[0]?.sessionId).toBe(sessionId);
    expect(state.draft.sessions?.[0]?.startTime).toBe("15:30");
  });
  it("keeps server-assigned Session IDs in the buffer immediately after publication", async () => {
    await mountLessons(profile);
    const baseline = auth.api.request.getMockImplementation()!;
    auth.api.request.mockImplementation(async (...args: unknown[]) =>
      String(args[0]).endsWith("/profile")
        ? {
            ...centre(true),
            sessions: [
              {
                session_id: "11111111-1111-4111-8111-111111111111",
                centre_id: "centre-one",
                day: "MONDAY",
                start_time: "16:00:00",
                end_time: "17:00:00",
                subject: "MATHEMATICS",
                level: "P3",
                tutoring_type: "GROUP",
              },
            ],
          }
        : baseline(...args),
    );
    await act(async () => state.save(false, true));
    expect(state.draft.sessions?.[0]?.sessionId).toBe(
      "11111111-1111-4111-8111-111111111111",
    );
  });
  it("imports into an empty centre and saves only private lesson keys", async () => {
    await mountLessons({});
    workspace.centres.push(importSource());
    await act(async () => {
      expect(await state.importLessons("centre-source", false)).toBe(true);
    });
    expect(state.draft.offerings?.[0]?.subject).toBe("ENGLISH");
    expect(writes()).toHaveLength(0);
    await act(async () => state.save());
    expect(writes()[0]?.[0]).toBe("/workspace/centre-one/lessons/draft");
    const body = JSON.parse(writes()[0]?.[1].body);
    expect(body).not.toHaveProperty("name");
    expect(body).not.toHaveProperty("is_public");
    expect(body.offerings).toHaveLength(1);
  });
  it("rechecks destination approval and retains its draft when approval is revoked", async () => {
    await openImport();
    const before = structuredClone(state.draft);
    workspace.centres[0] = centre(false);
    await act(async () => {
      expect(await state.importLessons("centre-source", true)).toBe(false);
    });
    expect(state.draft).toEqual(before);
    expect(writes()).toHaveLength(0);
  });
  it("uses update wording for an already-visible centre", async () => {
    workspace.centres = [{ ...centre(true), is_public: true }];
    mount(false, "/workspace/centres/details?centre=centre-one");
    await loaded();
    await waitFor(() => expect(state.lessonMode).toBe(true));
    await act(async () => state.save(false, true));
    expect(state.notification).toBe(
      "Offered lessons updated. Your centre remains visible to parents.",
    );
    fireEvent.click(screen.getByRole("tab", { name: "Registration status" }));
    expect(state.notification).toBe("");
  });
  it("opens the dedicated centre details editor and saves changes immediately", async () => {
    await mountLessons(profile);
    fireEvent.click(
      screen.getByRole("button", { name: "Edit centre details" }),
    );
    await screen.findByRole("heading", {
      name: "Edit centre details · Synthetic Centre",
    });
    expect(
      (screen.getByLabelText("Centre name") as HTMLInputElement).value,
    ).toBe("Synthetic Centre");
    expect(
      (screen.getByLabelText("Centre name") as HTMLInputElement).readOnly,
    ).toBe(true);
    expect(
      (screen.getByLabelText("Centre address") as HTMLInputElement).readOnly,
    ).toBe(true);
    expect(
      (screen.getByLabelText("Centre address") as HTMLInputElement).value,
    ).toBe("Synthetic address 310008");
    expect(screen.getByText("Read-only")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Centre identity" })).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Contact and public information" }),
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Description (optional)").tagName,
    ).toBe("TEXTAREA");
    expect(
      screen.queryByLabelText("Business registration identifier"),
    ).toBeNull();
    expect(screen.queryByText("Representative authority")).toBeNull();
    fireEvent.change(screen.getByLabelText("Contact email"), {
      target: { value: "updated@example.invalid" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(screen.getByTestId("path").textContent).toBe(
        "/workspace/centres/details",
      ),
    );
    const [path, options] = writes().find(([p]) => p.endsWith("/details"))!;
    expect(path).toBe("/workspace/centre-one/details");
    expect(JSON.parse(options.body)).toMatchObject({
      contactEmail: "updated@example.invalid",
      phoneNumber: profile.phoneNumber,
    });
    expect(JSON.parse(options.body)).not.toHaveProperty("name");
    expect(JSON.parse(options.body)).not.toHaveProperty("address");
    expect(state.notification).toBe("Centre details updated.");
  });
  it("warns and cancels without touching the destination or issuing writes", async () => {
    await openImport();
    expect(
      screen.getByRole("note", { name: "Import confirmation" }).textContent,
    ).toContain("overwrite");
    expect(screen.getAllByText("Source studio").length).toBeGreaterThan(0);
    const before = structuredClone(state.draft);
    fireEvent.click(screen.getByRole("button", { name: "Cancel import" }));
    expect(state.draft).toEqual(before);
    expect(writes()).toHaveLength(0);
    expect(screen.getByTestId("path").textContent).toBe(
      "/workspace/centres/details",
    );
  });
  it("overwrites rather than merges, ignores source private data and leaves live records unchanged", async () => {
    await openImport();
    const sourceBefore = structuredClone(workspace.centres[1]);
    fireEvent.click(
      screen.getByRole("button", { name: "Overwrite and import" }),
    );
    await waitFor(() =>
      expect(state.draft.offerings?.[0]?.subject).toBe("ENGLISH"),
    );
    expect(state.draft.offerings).toHaveLength(1);
    expect(state.draft.offerings?.[0]?.hourlyRate).toBe(90);
    expect(state.draft.sessions?.[0]).toEqual({
      day: "TUESDAY",
      startTime: "10:00",
      endTime: "12:00",
      subject: "ENGLISH",
      level: "P3",
      tutoringType: "GROUP",
    });
    expect(state.draft.name).toBe(profile.name);
    expect(state.draft.levelsOffered).toEqual(["P3"]);
    expect(state.draft.subjectsOffered).toEqual(["ENGLISH"]);
    expect(workspace.centres[1]).toEqual(sourceBefore);
    expect(writes()).toHaveLength(0);
    await waitFor(() =>
      expect(screen.getByTestId("path").textContent).toBe(
        "/workspace/centres/details",
      ),
    );
  });
  it("rechecks source ownership after confirmation and preserves the destination on failure", async () => {
    await openImport();
    const before = structuredClone(state.draft);
    workspace.centres[1] = {
      ...importSource(),
      owner_account_id: "different-owner",
    };
    await act(async () => {
      expect(await state.importLessons("centre-source", true)).toBe(false);
    });
    expect(state.draft).toEqual(before);
    expect(state.error).toContain("Both centres");
    expect(writes()).toHaveLength(0);
  });
  it("does not overwrite newly discovered destination data without confirmation", async () => {
    await mountLessons({});
    workspace.centres = [
      { ...centre(true, {}), offerings: profile.offerings! },
      importSource(),
    ];
    const before = structuredClone(state.draft);
    await act(async () => {
      expect(await state.importLessons("centre-source", false)).toBe(false);
    });
    expect(state.draft).toEqual(before);
    expect(state.error).toContain("confirm again");
  });
  it("does not show foreign-owned or unapproved centres in My centres", async () => {
    workspace.centres = [
      centre(true, {}),
      { ...importSource(), owner_account_id: "someone-else" },
      { ...importSource(), centre_id: "pending", approved: false },
    ];
    mount(false, "/workspace/centres");
    await loaded();
    expect(screen.getAllByRole("link", { name: "View centre" })).toHaveLength(
      1,
    );
    expect(screen.queryByText("Source studio")).toBeNull();
  });
  it("notifies after publication, returns to details and allows notification dismissal", async () => {
    await mountLessons(profile);
    fireEvent.click(
      screen.getByRole("button", { name: "Publish offered lessons" }),
    );
    await waitFor(() =>
      expect(
        screen.getByText(
          "Offered lessons published. Your centre is now visible to parents.",
        ),
      ).toBeTruthy(),
    );
    await waitFor(() =>
      expect(screen.getByTestId("path").textContent).toBe(
        "/workspace/centres/details",
      ),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss notification" }),
    );
    expect(state.notification).toBe("");
  });
  it("keeps a failed publication on its page without a success notification", async () => {
    await mountLessons(profile);
    auth.api.request.mockImplementationOnce(async () => {
      throw new Error("Publish unavailable; retry");
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Publish offered lessons" }),
    );
    await waitFor(() => expect(state.error).toContain("Publish unavailable"));
    expect(state.notification).toBe("");
    expect(screen.getByTestId("path").textContent).toBe("/workspace/lessons");
  });
  it("retains the destination draft when the source refresh fails", async () => {
    await openImport();
    const before = structuredClone(state.draft);
    auth.api.request.mockImplementationOnce(async () => {
      throw new Error("Network unavailable");
    });
    await act(async () => {
      expect(await state.importLessons("centre-source", true)).toBe(false);
    });
    expect(state.draft).toEqual(before);
    expect(state.error).toBe("Network unavailable");
    expect(writes()).toHaveLength(0);
  });
});

describe("Documented centre registration workflow", () => {
  it("blocks an empty submission with inline errors, focus and no writes", async () => {
    mount();
    await loaded();
    expect(
      screen.queryByRole("button", { name: "Register a new centre" }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Submit registration" }),
    );
    expect(
      screen.queryByText("Add offered lesson", { selector: "summary" }),
    ).toBeNull();
    expect(
      screen.getByLabelText("Centre name").getAttribute("aria-invalid"),
    ).toBe("true");
    expect(document.activeElement).toBe(screen.getByLabelText("Centre name"));
    expect(state.fields.address).toBeTruthy();
    expect(state.fields.authorityEvidence).toBeTruthy();
    expect(writes()).toHaveLength(0);
  });

  it.each([
    "name",
    "businessIdentifier",
    "contactEmail",
    "phoneNumber",
    "address",
    "postalCode",
    "latitude",
    "longitude",
    "region",
    "representativeName",
    "authorityEvidence",
  ])("requires valid %s before submission", async (field) => {
    mount();
    await loaded();
    await completeDetails();
    act(() => {
      if (field === "representativeName") state.setRepresentative("   ");
      else if (field === "authorityEvidence") state.setEvidence("   ");
      else {
        const invalid = { ...state.draft };
        delete invalid[field as keyof typeof invalid];
        if (field === "contactEmail") invalid.contactEmail = "invalid-email";
        state.setDraft(invalid);
      }
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Submit registration" }),
    );
    expect(state.detailsReady).toBe(false);
    expect(state.fields[field]).toBeTruthy();
    expect(
      screen.queryByText("Add offered lesson", { selector: "summary" }),
    ).toBeNull();
    expect(writes()).toHaveLength(0);
  });

  it("guards direct lesson URLs and retains incomplete details without creating a lesson", async () => {
    mount(false, "/workspace/register/lessons");
    await loaded();
    await waitFor(() =>
      expect(screen.getByTestId("path").textContent).toBe("/workspace/status"),
    );
    expect(
      screen.queryByText("Add offered lesson", { selector: "summary" }),
    ).toBeNull();
    expect(
      screen.queryByRole("region", { name: "Offered lessons overview" }),
    ).toBeNull();
    expect(writes()).toHaveLength(0);
  });

  it("blocks pending and rejected centres even when a complete lesson draft is injected", async () => {
    for (const status of ["PENDING", "DENIED"] as const) {
      workspace.centres = [centre(false, profile)];
      workspace.registrations = [registration(status)];
      mount(false, "/workspace/lessons?centre=centre-one");
      await loaded();
      await waitFor(() =>
        expect(screen.getByTestId("path").textContent).toBe(
          "/workspace/status",
        ),
      );
      expect(
        screen.queryByText("Add offered lesson", { selector: "summary" }),
      ).toBeNull();
      await act(async () => {
        state.begin("centre-one");
        state.setDraft(profile);
        await state.save(false, true);
      });
      expect(writes()).toHaveLength(0);
      cleanup();
    }
  });

  it("waits for address resolution before registration submission", async () => {
    const baseline = auth.api.request.getMockImplementation()!;
    let finish!: (value: unknown) => void;
    auth.api.request.mockImplementation((...args: unknown[]) =>
      String(args[0]).startsWith("/maps/region")
        ? new Promise((resolve) => {
            finish = resolve;
          })
        : baseline(...args),
    );
    mount();
    await loaded();
    await completeDetails();
    act(() => state.updateAddress("new address"));
    let job!: Promise<void>;
    act(() => {
      job = state.chooseAddress({
        address: "Selected address",
        postalCode: "310008",
        latitude: 1.33,
        longitude: 103.85,
      });
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Submit registration" }),
    );
    expect(writes()).toHaveLength(0);
    expect(state.detailsReady).toBe(false);
    await act(async () => {
      finish({ region: "CENTRAL" });
      await job;
    });
    expect(state.detailsReady).toBe(true);
    expect(
      screen.queryByText("Add offered lesson", { selector: "summary" }),
    ).toBeNull();
  });

  it("keeps legacy exam-tagged lessons editable but excludes obsolete metadata from saved drafts", async () => {
    const legacy = {
      ...profile,
      offerings: profile.offerings!.map((o) => ({ ...o, exam: "O_LEVEL" })),
    };
    const original = structuredClone(legacy);
    await mountLessons(profile);
    act(() => state.setDraft(legacy));
    expect(screen.queryByRole("combobox", { name: "Exam" })).toBeNull();
    expect(screen.queryByText(/O-level|PSLE|A-level/)).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Edit Mathematics P3 Group" }),
    );
    fireEvent.change(screen.getByRole("spinbutton", { name: /Hourly fee/ }), {
      target: { value: "45" },
    });
    fireEvent.click(
      screen
        .getByRole("region", { name: "Edit offered lesson" })
        .querySelector(".offering-save")!,
    );
    await act(async () => {
      await state.save();
    });
    const write = auth.api.request.mock.calls.find(
      ([path]) => path === "/workspace/centre-one/lessons/draft",
    );
    expect(write).toBeTruthy();
    const saved = JSON.parse(write![1].body).offerings[0];
    expect(saved).toMatchObject({
      level: "P3",
      subject: "MATHEMATICS",
      hourlyRate: 45,
    });
    expect(saved).not.toHaveProperty("exam");
    expect(legacy).toEqual(original);
  });
  it("shows historical review lessons by year and subject without deriving an exam label", () => {
    const historical = {
      ...profile,
      offerings: profile.offerings!.map((o) => ({ ...o, exam: "O_LEVEL" })),
    };
    render(<CentreProfileSummary profile={historical} />);
    expect(
      screen.getByRole("heading", { name: "P3 · Mathematics · Group" }),
    ).toBeTruthy();
    expect(screen.queryByText(/O-level|PSLE|A-level|Exam pathway/)).toBeNull();
    expect(historical.offerings[0]?.exam).toBe("O_LEVEL");
  });
  it("routes tabs to separate pages, preserves details across tabs, and shows decision reasons honestly", async () => {
    workspace.registrations = [
      { ...registration(), registration_id: "pending" },
      {
        ...registration("APPROVED"),
        registration_id: "approved",
        decision_reason: null,
      },
      { ...registration("DENIED"), registration_id: "rejected" },
      {
        ...registration("DENIED"),
        registration_id: "no-reason",
        decision_reason: null,
      },
    ];
    mount();
    await loaded();
    expect(
      screen.queryByRole("table", { name: "Submitted registrations" }),
    ).toBeNull();
    fireEvent.change(screen.getByLabelText("Centre name"), {
      target: { value: "Unsaved centre name" },
    });
    fireEvent.click(screen.getByRole("tab", { name: "Registration status" }));
    expect(screen.getByTestId("path").textContent).toBe("/workspace/status");
    const table = screen.getByRole("table", {
      name: "Submitted registrations",
    });
    expect(table.querySelectorAll("tbody tr")).toHaveLength(4);
    expect(screen.getByText("Provide clearer evidence")).toBeTruthy();
    expect(screen.getAllByText("No reason provided")).toHaveLength(2);
    expect(screen.getByText("Awaiting review")).toBeTruthy();
    expect(screen.queryByLabelText("Centre name")).toBeNull();
    fireEvent.change(
      screen.getByRole("combobox", { name: "Show registrations" }),
      { target: { value: "DENIED" } },
    );
    expect(table.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(screen.queryByText("Awaiting review")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Register centre" }));
    expect(
      (screen.getByLabelText("Centre name") as HTMLInputElement).value,
    ).toBe("Unsaved centre name");
    expect(writes()).toHaveLength(0);
  });
  it("supports year → subject without exam selection or inferred overview labels", async () => {
    await mountLessons({});
    expect(screen.queryByRole("combobox", { name: "Subject" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Exam" })).toBeNull();
    chooseLesson("MATHEMATICS", "JC1");
    fireEvent.change(screen.getByRole("spinbutton", { name: /Hourly fee/ }), {
      target: { value: "85" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add lesson" }));
    expect(state.draft.offerings?.[0]).toMatchObject({
      level: "JC1",
      subject: "MATHEMATICS",
      hourlyRate: 85,
    });
    const year = screen.getByRole("region", { name: "JC1 offered lessons" });
    expect(state.draft.offerings?.[0]).not.toHaveProperty("exam");
    expect(screen.queryByText(/Exam pathway|A-level|O-level|PSLE/)).toBeNull();
    expect(
      year.querySelector('[aria-label="Mathematics JC1 Group offering"]'),
    ).toBeTruthy();
    openLessonEditor();
    fireEvent.change(screen.getByRole("combobox", { name: "Academic level" }), {
      target: { value: "P4" },
    });
    expect(
      (screen.getByRole("combobox", { name: "Subject" }) as HTMLSelectElement)
        .value,
    ).toBe("");
    expect(
      (screen.getByRole("combobox", { name: "Subject" }) as HTMLSelectElement)
        .disabled,
    ).toBe(false);
  });
  it("redirects a successful registration to the status table", async () => {
    const baseline = auth.api.request.getMockImplementation()!;
    auth.api.request.mockImplementation(async (...args: unknown[]) => {
      if (String(args[0]).endsWith("/submit"))
        workspace.registrations = [registration()];
      return baseline(...args);
    });
    mount();
    await loaded();
    await complete();
    fireEvent.click(
      screen.getByRole("button", { name: "Submit registration" }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("path").textContent).toBe("/workspace/status"),
    );
    expect(
      screen.getByRole("table", { name: "Submitted registrations" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("table", { name: "Submitted registrations" })
        .textContent,
    ).toContain("Pending");
  });
  it("keeps a failed submission on the details screen with its draft intact", async () => {
    const baseline = auth.api.request.getMockImplementation()!;
    auth.api.request.mockImplementation(async (...args: unknown[]) => {
      if (String(args[0]).endsWith("/submit"))
        throw new Error("Synthetic submission failure");
      return baseline(...args);
    });
    mount();
    await loaded();
    await complete();
    fireEvent.click(
      screen.getByRole("button", { name: "Submit registration" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Submit registration" }),
    );
    await waitFor(() => expect(state.error).toBeTruthy());
    expect(screen.getByTestId("path").textContent).toBe("/");
    expect(state.draft.name).toBe(profile.name);
  });
  it("selects OneMap geography automatically and clears it when the address changes", async () => {
    const baseline = auth.api.request.getMockImplementation()!;
    auth.api.request.mockImplementation(async (...args: unknown[]) =>
      String(args[0]).startsWith("/maps/search")
        ? {
            results: [
              {
                address: "TEST SELECTED ADDRESS",
                postalCode: "310008",
                latitude: 1.33,
                longitude: 103.85,
              },
            ],
          }
        : String(args[0]).startsWith("/maps/region")
          ? { region: "NORTH_EAST" }
          : baseline(...args),
    );
    mount();
    await loaded();
    act(() => state.updateAddress("310008"));
    await act(async () => state.lookupAddress());
    await act(async () => state.chooseAddress(state.addressResults[0]!));
    expect(state.draft.region).toBe("NORTH_EAST");
    expect(state.draft.latitude).toBe(1.33);
    act(() => state.updateAddress("different address"));
    expect(state.draft.latitude).toBeUndefined();
    expect(state.draft.region).toBeUndefined();
    expect(state.draft.postalCode).toBeUndefined();
  });
  it("does not apply a late address result after the user edits their query", async () => {
    let finish!: (value: unknown) => void;
    const baseline = auth.api.request.getMockImplementation()!;
    auth.api.request.mockImplementation(async (...args: unknown[]) =>
      String(args[0]).startsWith("/maps/search")
        ? new Promise((resolve) => {
            finish = resolve;
          })
        : baseline(...args),
    );
    mount();
    await loaded();
    act(() => state.updateAddress("old address"));
    let job!: Promise<void>;
    act(() => {
      job = state.lookupAddress();
    });
    act(() => state.updateAddress("new address"));
    await act(async () => {
      finish({
        results: [
          {
            address: "OLD RESULT",
            postalCode: "310008",
            latitude: 1.33,
            longitude: 103.85,
          },
        ],
      });
      await job;
    });
    expect(state.addressResults).toEqual([]);
    expect(state.addressQuery).toBe("new address");
  });
  it("builds subject-level group and individual fees without coordinate or region inputs", async () => {
    await mountLessons({});
    expect(screen.queryByLabelText("Latitude")).toBeNull();
    expect(screen.queryByLabelText("Longitude")).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Region" })).toBeNull();
    expect(screen.queryByLabelText("Monthly fee (S$)")).toBeNull();
    chooseLesson("MATHEMATICS", "P3");
    fireEvent.change(screen.getByRole("combobox", { name: "Academic level" }), {
      target: { value: "P3" },
    });
    fireEvent.change(screen.getByRole("spinbutton", { name: /Hourly fee/ }), {
      target: { value: "35.50" },
    });
    expect(state.draft.offerings ?? []).toHaveLength(0);
    expect(
      screen.getAllByPlaceholderText(
        "For example: Minimum 2 hours per session; 8 hours per month. Materials charged separately.",
      ),
    ).toHaveLength(1);
    fireEvent.click(
      screen
        .getByRole("region", { name: "New offered lesson" })
        .querySelector(".offering-save")!,
    );
    expect(screen.queryByRole("spinbutton", { name: /Hourly fee/ })).toBeNull();
    expect(screen.getByText("S$35.50")).toBeTruthy();
    chooseLesson();
    fireEvent.change(screen.getByRole("combobox", { name: "Academic level" }), {
      target: { value: "P3" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Tuition format" }), {
      target: { value: "INDIVIDUAL" },
    });
    fireEvent.change(screen.getByRole("spinbutton", { name: /Hourly fee/ }), {
      target: { value: "95" },
    });
    fireEvent.change(
      screen.getByRole("textbox", { name: "Fee comments (optional)" }),
      { target: { value: "Minimum 2 hours per session" } },
    );
    fireEvent.click(
      screen
        .getByRole("region", { name: "New offered lesson" })
        .querySelector(".offering-save")!,
    );
    expect(state.draft.offerings?.map((o) => o.tutoringType)).toEqual([
      "GROUP",
      "INDIVIDUAL",
    ]);
    expect(state.draft.offerings?.[0]?.hourlyRate).toBe(35.5);
    expect(state.draft.offerings?.[1]?.hourlyRate).toBe(95);
    expect(
      screen.getAllByText("Minimum 2 hours per session").length,
    ).toBeGreaterThan(0);
    expect(
      screen
        .getByRole("region", { name: "P3 offered lessons" })
        .querySelectorAll("article"),
    ).toHaveLength(2);
  });
  it("edits a card atomically, cancels safely and restores deleted prices with their linked lessons", async () => {
    await mountLessons(profile);
    fireEvent.click(
      screen.getByRole("button", { name: "Edit Mathematics P3 Group" }),
    );
    fireEvent.change(screen.getByRole("spinbutton", { name: /Hourly fee/ }), {
      target: { value: "80" },
    });
    expect(state.draft.offerings?.[0]?.hourlyRate).toBe(35);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(state.draft.offerings?.[0]?.hourlyRate).toBe(35);
    fireEvent.click(
      screen.getByRole("button", { name: "Edit Mathematics P3 Group" }),
    );
    fireEvent.change(screen.getByRole("spinbutton", { name: /Hourly fee/ }), {
      target: { value: "45.50" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save lesson" }));
    expect(state.draft.offerings?.[0]?.hourlyRate).toBe(45.5);
    expect(state.draft.sessions).toHaveLength(1);
    fireEvent.click(
      screen.getByRole("button", { name: "Delete Mathematics P3 Group" }),
    );
    expect(state.draft.offerings).toHaveLength(0);
    expect(state.draft.sessions).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Undo delete" }));
    expect(state.draft.offerings?.[0]?.hourlyRate).toBe(45.5);
    expect(state.draft.sessions).toHaveLength(1);
  });
  it("rejects duplicate cards and invalid fees without mutating the shared draft", async () => {
    await mountLessons(profile);
    chooseLesson();
    fireEvent.change(screen.getByRole("combobox", { name: "Academic level" }), {
      target: { value: "P3" },
    });
    fireEvent.click(
      screen
        .getByRole("region", { name: "New offered lesson" })
        .querySelector(".offering-save")!,
    );
    expect(
      screen.getByText(
        /A listing with this level, subject and tuition format already exists/,
      ),
    ).toBeTruthy();
    expect(
      (
        screen
          .getByRole("region", { name: "New offered lesson" })
          .querySelector(".offering-save") as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    fireEvent.blur(screen.getByRole("spinbutton", { name: /Hourly fee/ }));
    expect(
      screen
        .getByRole("spinbutton", { name: /Hourly fee/ })
        .getAttribute("aria-invalid"),
    ).toBe("true");
    expect(state.draft.offerings).toHaveLength(1);
    expect(writes()).toHaveLength(0);
  });
  it("keeps the overview on details and creation/editing on a separate page", async () => {
    await mountLessons(profile);
    const overview = screen.getByRole("region", {
      name: "Offered lessons overview",
    });
    expect(overview.closest("form")).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Subject" })).toBeNull();
    chooseLesson();
    expect(screen.getByTestId("path").textContent).toBe(
      "/workspace/centres/lesson-entry",
    );
    expect(
      screen.queryByRole("region", { name: "Offered lessons overview" }),
    ).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: "Academic level" }), {
      target: { value: "P3" },
    });
    const add = screen
      .getByRole("region", { name: "New offered lesson" })
      .querySelector(".offering-save") as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    fireEvent.change(screen.getByRole("combobox", { name: "Tuition format" }), {
      target: { value: "INDIVIDUAL" },
    });
    expect(add.disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Edit Mathematics P3 Group" }),
    );
    expect(
      (
        screen.getByRole("button", {
          name: "Save lesson",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    expect(
      screen
        .getByRole("region", { name: "Edit offered lesson" })
        .closest("form"),
    ).toBeNull();
  });
  it("saves a private draft after all optional offering collections are cleared", async () => {
    mount();
    await loaded();
    await act(async () =>
      state.setDraft({
        name: "Incomplete",
        levelsOffered: [],
        subjectsOffered: [],
        sessions: [],
      }),
    );
    await act(async () => state.save());
    expect(JSON.parse(writes()[0]?.[1].body)).toEqual({
      profile: { name: "Incomplete" },
    });
  });
  it("uses approved identity for lessons while retaining a separate pending identity draft", async () => {
    workspace.centres = [
      centre(true, { ...profile, name: "Proposed unreviewed name" }),
    ];
    workspace.registrations = [registration("APPROVED")];
    mount(false, "/workspace/lessons?centre=centre-one");
    await loaded();
    await waitFor(() => expect(state.lessonMode).toBe(true));
    expect(state.draft.name).toBe(profile.name);
    await act(async () => state.save());
    expect(writes()[0]?.[0]).toBe("/workspace/centre-one/lessons/draft");
    expect(JSON.parse(writes()[0]?.[1].body)).not.toHaveProperty("name");
    fireEvent.click(screen.getByRole("tab", { name: "Register centre" }));
    act(() => state.begin("centre-one"));
    expect(state.draft.name).toBe("Proposed unreviewed name");
    expect(state.draft).not.toHaveProperty("offerings");
  });
  it("has no next step or lesson editor during registration", async () => {
    mount();
    await loaded();
    await completeDetails();
    expect(screen.queryByRole("button", { name: /Next:/ })).toBeNull();
    expect(
      screen.queryByRole("region", { name: "Offered lessons overview" }),
    ).toBeNull();
    expect(
      screen.queryByText("Add offered lesson", { selector: "summary" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Submit registration" }),
    ).toBeTruthy();
    expect(writes()).toHaveLength(0);
  });

  it("saves an incomplete private draft without submitting or calling Google", async () => {
    mount();
    await loaded();
    expect(
      screen.queryByRole("button", { name: "Register a new centre" }),
    ).toBeNull();
    fireEvent.change(screen.getByLabelText("Centre name"), {
      target: { value: "Private draft" },
    });
    expect(
      screen.queryByRole("button", { name: "Save private draft" }),
    ).toBeNull();
    expect(screen.queryByText("Your details drafts")).toBeNull();
    await act(async () => state.save()); // Internal staging remains supported, not a UI action.
    await waitFor(() =>
      expect(state.message).toBe("Private details draft saved."),
    );
    expect(writes()).toHaveLength(1);
    expect(writes()[0]?.[0]).toBe("/workspace/drafts");
    expect(JSON.parse(writes()[0]?.[1].body)).toEqual({
      profile: { name: "Private draft" },
    });
    expect(
      auth.api.request.mock.calls.some(
        ([path]) => path.includes("places") || path.includes("maps"),
      ),
    ).toBe(false);
  });
  it("retains invalid input and highlights required submission fields before writing", async () => {
    mount();
    await loaded();
    await act(async () => state.setDraft({ name: "Retained" }));
    await act(async () => state.save(true));
    expect(writes()).toHaveLength(0);
    expect(state.draft.name).toBe("Retained");
    expect(state.fields.address).toBeTruthy();
    expect(state.fields.authorityEvidence).toBeTruthy();
  });
  it("saves then submits a complete snapshot with authority evidence, never approval flags", async () => {
    mount();
    await loaded();
    await complete();
    await act(async () => state.save(true));
    expect(writes().map(([path]) => path)).toEqual([
      "/workspace/drafts",
      "/workspace/centre-one/submit",
    ]);
    expect(JSON.parse(writes()[0]?.[1].body).profile).not.toHaveProperty(
      "offerings",
    );
    expect(JSON.parse(writes()[0]?.[1].body).profile).not.toHaveProperty(
      "sessions",
    );
    expect(JSON.parse(writes()[1]?.[1].body)).toEqual({
      representativeName: "Representative",
      authorityEvidence: "Synthetic authority evidence",
    });
    expect(
      writes().every(([, , protectedRequest]) => protectedRequest === true),
    ).toBe(true);
    expect(state.message).toContain("No approval badge");
  });
  it("retains a successfully saved draft ID if submission fails, avoiding a duplicate new centre", async () => {
    auth.api.request.mockImplementation(async (path: string) => {
      if (path === "/workspace") return workspace;
      if (path.endsWith("/submit"))
        throw new Error("A conflicting application is already awaiting review");
      return { centre_id: "centre-one" };
    });
    mount();
    await loaded();
    await complete();
    await act(async () => state.save(true));
    expect(state.centreId).toBe("centre-one");
    expect(state.draft).toEqual(profile);
    expect(state.error).toContain("conflicting");
    await act(async () => state.save(true));
    expect(
      writes().filter(([path]) => path === "/workspace/drafts"),
    ).toHaveLength(1);
    expect(
      writes().some(([path]) => path === "/workspace/centre-one/draft"),
    ).toBe(true);
  });
  it("shows denial reason/history and prevents a second pending submission", async () => {
    workspace = {
      centres: [
        {
          centre_id: "centre-one",
          name: profile.name,
          profile_data: profile,
          latitude: null,
          longitude: null,
          levels_offered: [],
          subjects_offered: [],
          sessions: [],
          approved: false,
          is_public: false,
          fee_per_month: null,
        },
      ],
      registrations: [registration(), registration("DENIED")],
    };
    mount();
    await loaded();
    fireEvent.click(screen.getByRole("tab", { name: "Registration status" }));
    expect(screen.getByText("Provide clearer evidence")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Register centre" }));
    act(() => state.begin("centre-one"));
    fireEvent.click(
      screen.getByRole("button", { name: "Submit registration" }),
    );
    expect(
      screen
        .getByRole("button", { name: "Submit registration" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(screen.queryByText("Provide clearer evidence")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cancel editing" }));
    expect(screen.getByText("Provide clearer evidence")).toBeTruthy();
    expect(writes()).toHaveLength(0);
  });
  it("clears private state on account change and does not submit after an old draft save completes", async () => {
    let finish!: (value: unknown) => void;
    auth.api.request.mockImplementation(async (path: string) =>
      path === "/workspace/drafts"
        ? new Promise((resolve) => {
            finish = resolve;
          })
        : workspace,
    );
    const view = mount();
    await loaded();
    await complete();
    let job!: Promise<boolean | void>;
    act(() => {
      job = state.save(true);
    });
    auth.account = null;
    view.rerender(
      <MemoryRouter>
        <CentreProvider>
          <Probe />
          <CentreWorkspacePage />
        </CentreProvider>
      </MemoryRouter>,
    );
    await act(async () => {
      finish({ centre_id: "centre-one" });
      await job;
    });
    expect(state.draft).toEqual({});
    expect(state.centreId).toBe("");
    expect(writes()).toHaveLength(1);
  });
  it("publishes only through the approved-owner profile operation", async () => {
    await mountLessons(profile);
    expect(
      screen.queryByRole("button", { name: "Save private lesson draft" }),
    ).toBeNull();
    auth.api.request.mockClear();
    await act(async () => state.save(false, true));
    expect(writes().map(([path]) => path)).toEqual([
      "/workspace/centre-one/profile",
    ]);
  });
  it("opens approved unpublished lessons on direct links and revokes the editor after refresh", async () => {
    await mountLessons({});
    expect(
      screen.getByRole("button", { name: "Add offered lessons" }),
    ).toBeTruthy();
    workspace = { ...workspace, centres: [centre(false)] };
    await act(async () => state.reload());
    await waitFor(() =>
      expect(screen.getByTestId("path").textContent).toBe("/workspace/status"),
    );
    expect(
      screen.queryByText("Add offered lesson", { selector: "summary" }),
    ).toBeNull();
  });
  it("does not grant lesson access from an old approved submission or another owner's centre", async () => {
    workspace.centres = [{ ...centre(true), owner_account_id: "someone-else" }];
    workspace.registrations = [registration("APPROVED")];
    mount(false, "/workspace/lessons?centre=centre-one");
    await loaded();
    await waitFor(() =>
      expect(screen.getByTestId("path").textContent).toBe("/workspace/status"),
    );
    expect(
      screen.queryByText("Add offered lesson", { selector: "summary" }),
    ).toBeNull();
  });
  it("keeps status log-only and opens approved invisible centres from My centres", async () => {
    workspace.centres = [centre(true, {})];
    workspace.registrations = [registration("APPROVED")];
    mount(false, "/workspace/status");
    await loaded();
    expect(
      screen.queryByRole("button", { name: "Manage offered lessons" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: /View registration/ }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "My centres" }));
    expect(screen.getByText("Not visible")).toBeTruthy();
    expect(screen.getByText("No published lessons")).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "View centre" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Add offered lessons" }),
      ).toBeTruthy(),
    );
    expect(screen.getByTestId("path").textContent).toBe(
      "/workspace/centres/details",
    );
  });
  it("allows an empty private lesson buffer but rejects publishing the final lesson deletion", async () => {
    await mountLessons(profile);
    act(() =>
      state.setDraft({
        ...state.draft,
        offerings: [],
        sessions: [],
        levelsOffered: [],
        subjectsOffered: [],
      }),
    );
    await act(async () => state.save());
    expect(writes()[0]?.[0]).toBe("/workspace/centre-one/lessons/draft");
    auth.api.request.mockClear();
    await act(async () => state.save(false, true));
    expect(writes()).toHaveLength(0);
    expect(state.error).toContain("highlighted");
  });

  it("clears corrected registration fields and the validation banner without resubmitting", async () => {
    mount();
    await loaded();
    fireEvent.click(
      screen.getByRole("button", { name: "Submit registration" }),
    );
    expect(state.fields.name).toBeTruthy();
    expect(state.error).toBeTruthy();
    await completeDetails();
    expect(state.fields).toEqual({});
    expect(state.error).toBe("");
    expect(
      screen.getByLabelText("Centre name").getAttribute("aria-invalid"),
    ).toBe("false");
    expect(writes()).toHaveLength(0);
  });
  it("clears duplicate permutation warnings immediately and has no overview add shortcut", async () => {
    await mountLessons(profile);
    const overview = screen.getByRole("region", {
      name: "Offered lessons overview",
    });
    expect(overview.querySelectorAll("button")).toHaveLength(2);
    chooseLesson();
    expect(screen.getByText(/A listing with this level/)).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Tuition format" }), {
      target: { value: "INDIVIDUAL" },
    });
    expect(screen.queryByText(/A listing with this level/)).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: "Tuition format" }), {
      target: { value: "GROUP" },
    });
    expect(screen.getByText(/A listing with this level/)).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Subject" }), {
      target: { value: "ENGLISH" },
    });
    expect(screen.queryByText(/A listing with this level/)).toBeNull();
    expect(writes()).toHaveLength(0);
  });
  it("filters one populated level and recovers when its last listing is deleted", async () => {
    await mountLessons({
      ...profile,
      offerings: [
        ...profile.offerings!,
        { ...profile.offerings![0]!, level: "JC1" },
      ],
    });
    const select = screen.getByRole("combobox", {
      name: "Filter by level",
    }) as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(["P3", "JC1"]);
    expect(
      screen.queryByRole("region", { name: "JC1 offered lessons" }),
    ).toBeNull();
    fireEvent.change(select, { target: { value: "JC1" } });
    expect(
      screen.queryByRole("region", { name: "P3 offered lessons" }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Delete Mathematics JC1 Group" }),
    );
    expect([...select.options].map((o) => o.value)).toEqual(["P3"]);
    expect(select.value).toBe("P3");
    fireEvent.click(
      screen.getByRole("button", { name: "Delete Mathematics P3 Group" }),
    );
    expect(
      screen.queryByRole("combobox", { name: "Filter by level" }),
    ).toBeNull();
    chooseLesson();
    expect(
      (
        screen.getByRole("combobox", {
          name: "Academic level",
        }) as HTMLSelectElement
      ).options.length,
    ).toBe(13);
  });
  it("paginates to at most two card rows and keeps every listing reachable", async () => {
    const width = window.innerWidth;
    Object.defineProperty(window, "innerWidth", {
      value: 320,
      configurable: true,
    });
    try {
      await mountLessons({
        ...profile,
        offerings: [
          ...(
            ["MATHEMATICS", "ENGLISH", "SCIENCE", "CHINESE", "PHYSICS"] as const
          ).map((subject) => ({ ...profile.offerings![0]!, subject })),
        ],
      });
      const overview = screen.getByRole("region", {
        name: "Offered lessons overview",
      });
      await waitFor(() =>
        expect(overview.querySelectorAll("article")).toHaveLength(2),
      );
      expect(screen.getByText("Page 1 of 3")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Next lessons" }));
      expect(overview.querySelectorAll("article")).toHaveLength(2);
      fireEvent.click(screen.getByRole("button", { name: "Next lessons" }));
      expect(overview.querySelectorAll("article")).toHaveLength(1);
      expect(
        screen.getByRole("button", { name: "Edit Physics P3 Group" }),
      ).toBeTruthy();
    } finally {
      Object.defineProperty(window, "innerWidth", {
        value: width,
        configurable: true,
      });
    }
  });
});

describe("Administrator registration review", () => {
  it("clears the missing-reason warning as soon as the administrator supplies a reason", async () => {
    mount(true);
    await loaded();
    await act(async () => state.openReview("registration-one"));
    fireEvent.click(
      screen.getByRole("button", { name: "Approve registration" }),
    );
    expect(state.error).toBe("Enter a decision reason.");
    fireEvent.change(screen.getByLabelText("Decision reason"), {
      target: { value: "Authority confirmed" },
    });
    expect(state.error).toBe("");
    expect(state.fields.decisionReason).toBeUndefined();
    expect(writes()).toHaveLength(0);
  });
  it("does not reopen a cancelled selection when its response arrives late", async () => {
    let finish!: (value: unknown) => void;
    const baseline = auth.api.request.getMockImplementation()!;
    auth.api.request.mockImplementation(async (...args: unknown[]) =>
      String(args[0]).endsWith("/registrations/registration-one")
        ? new Promise((resolve) => {
            finish = resolve;
          })
        : baseline(...args),
    );
    mount(true);
    await loaded();
    let job!: Promise<void>;
    act(() => {
      job = state.openReview("registration-one");
      state.closeReview();
    });
    await act(async () => {
      finish({ registration: registration(), history: [] });
      await job;
    });
    expect(state.review).toBeNull();
    expect(writes()).toHaveLength(0);
  });
  it("requires a reason and sends the immutable selected version with approval", async () => {
    mount(true);
    await loaded();
    await act(async () => state.openReview("registration-one"));
    await act(async () => state.decide("APPROVED"));
    expect(writes()).toHaveLength(0);
    expect(state.error).toBe("Enter a decision reason.");
    await act(async () => state.setReason("Reviewed business and authority"));
    await act(async () => state.decide("APPROVED"));
    expect(JSON.parse(writes()[0]?.[1].body)).toEqual({
      decision: "APPROVED",
      reason: "Reviewed business and authority",
      version: 3,
    });
    expect(state.review).toBeNull();
  });
  it("cancels without a decision and supports a reasoned denial", async () => {
    mount(true);
    await loaded();
    await act(async () => state.openReview("registration-one"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel review" }));
    expect(writes()).toHaveLength(0);
    await act(async () => state.openReview("registration-one"));
    await act(async () => state.setReason("Evidence incomplete"));
    await act(async () => state.decide("DENIED"));
    expect(JSON.parse(writes()[0]?.[1].body).decision).toBe("DENIED");
  });
  it("refreshes and closes a stale review without pretending the decision succeeded", async () => {
    const baseline = auth.api.request.getMockImplementation()!;
    auth.api.request.mockImplementation(async (...args: unknown[]) => {
      if (String(args[0]).endsWith("/decision"))
        throw new Error("The application version or decision has changed");
      return baseline(...args);
    });
    mount(true);
    await loaded();
    await act(async () => state.openReview("registration-one"));
    await act(async () => state.setReason("Reviewed"));
    await act(async () => state.decide("APPROVED"));
    expect(state.review).toBeNull();
    expect(state.error).toContain("version");
    expect(state.message).toBe("");
  });
  it("loads subsequent queue pages with bounded pagination", async () => {
    mount(true);
    await loaded();
    await act(async () => state.page(100));
    expect(state.queueOffset).toBe(100);
    expect(
      auth.api.request.mock.calls.some(
        ([path]) => path === "/admin/registrations?limit=100&offset=100",
      ),
    ).toBe(true);
  });
});
