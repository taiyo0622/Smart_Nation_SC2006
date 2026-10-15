import { createRoot } from "react-dom/client";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { CentreWorkspacePage } from "../src/pages/CentreWorkspacePage";
import { RegistrationReviewPage } from "../src/pages/RegistrationReviewPage";
import {
  CentreWorkflowContext,
  useCentres,
  type RegistrationRecord,
} from "../src/contexts/CentreContext";
import { AuthProvider, AuthPreviewContext } from "../src/contexts/AuthContext";
import { ApiClient } from "../src/api";
import type { ProfileData } from "../../src/domain/validation";
import {
  centreDetailsData,
  registrationData,
} from "../../src/domain/validation";
import { subjects } from "../src/types";
import type { MapAddress } from "../src/types";
import "../src/styles.css";
import "../src/styles.centres.css";
import "../src/styles.centre-form.css";
import "../src/styles.workspace-review.css";
import "./preview.css";

const identity = {
  name: "Preview learning studio",
  businessIdentifier: "SYNTHETIC-UI-ONLY",
  contactEmail: "training@example.invalid",
  phoneNumber: "60000000",
  address: "SYNTHETIC PREVIEW ADDRESS",
  postalCode: "310008",
  latitude: 1.33,
  longitude: 103.85,
  region: "CENTRAL" as const,
};
const offerings: NonNullable<ProfileData["offerings"]> = [
  ...subjects.slice(0, 8).flatMap((subject) =>
    (["GROUP", "INDIVIDUAL"] as const).map((tutoringType) => ({
      subject,
      level: "P3" as const,
      tutoringType,
      hourlyRate: tutoringType === "GROUP" ? 35.5 : 85,
      feeComments: "UI-only example. Minimum 2 hours per session.",
    })),
  ),
  {
    subject: "MATHEMATICS",
    level: "JC1",
    tutoringType: "GROUP",
    hourlyRate: 80,
    feeComments: "Synthetic example.",
  },
];
const records: RegistrationRecord[] = (
  ["PENDING", "PENDING", "PENDING", "APPROVED", "DENIED"] as const
).map((status, index) => ({
  registration_id: "synthetic-" + index,
  centre_id: "synthetic-centre-" + index,
  applicant_account_id: "synthetic-owner",
  application_type: "NEW_CENTRE",
  status,
  version: index + 1,
  submitted_profile: {
    ...identity,
    name: [
      "Preview learning studio",
      "Preview tuition centre",
      "Preview study space",
      "Preview academy",
      "Preview lessons",
    ][index]!,
  },
  representative_name: "UI-only representative",
  authority_evidence:
    "Synthetic authority reference for visual review only. No real document, account or registration is used.",
  decision_reason:
    status === "DENIED"
      ? "Synthetic example: Please provide clearer authority evidence."
      : null,
  submitted_at: "2026-10-15T01:00:00Z",
  decided_at: status === "PENDING" ? null : "2026-10-15T02:00:00Z",
}));

/** Dev-only actual components with synthetic context. No API requests, accounts or writes. */
function Preview({ mode }: { mode: string }) {
  const view = new URLSearchParams(location.search).get("view") ?? "lessons";
  const [draft, setDraft] = useState<Partial<ProfileData>>(
    view === "correction"
      ? { ...records[4]!.submitted_profile }
      : {
          ...identity,
          offerings,
          sessions: offerings.map((o) => ({
            ...o,
            day: "MONDAY" as const,
            startTime: "16:00",
            endTime: "18:00",
          })),
        },
  );
  const [representative, setRepresentative] = useState(
      "UI-only representative",
    ),
    [evidence, setEvidence] = useState("Synthetic authority reference");
  const [reason, setReason] = useState(""),
    [review, setReview] = useState<ReturnType<typeof useCentres>["review"]>(
      view === "admin"
        ? { registration: records[0]!, history: [records[0]!] }
        : null,
    );
  const [addressQuery, setQuery] = useState(identity.address),
    [results, setResults] = useState<MapAddress[]>([]);
  const busy = mode === "disabled" || mode === "loading";
  const [centreId, setCentreId] = useState(
    view === "correction" ? records[4]!.centre_id : "synthetic-centre",
  );
  const [correction, setCorrection] = useState<RegistrationRecord | null>(
    view === "correction" ? records[4]! : null,
  );
  const [notification, notify] = useState("");
  const previewCentres = ["synthetic-centre", "synthetic-source"].map(
    (id, index) => ({
      centre_id: id,
      owner_account_id: "preview-owner",
      name: index ? "Preview second studio" : identity.name,
      place_id: null,
      business_identifier: identity.businessIdentifier,
      address: identity.address,
      postal_code: identity.postalCode,
      latitude: String(identity.latitude),
      longitude: String(identity.longitude),
      region: identity.region,
      contact_email: identity.contactEmail,
      phone_number: identity.phoneNumber,
      fee_per_month: null,
      levels_offered: offerings.map((o) => o.level),
      subjects_offered: offerings.map((o) => o.subject),
      is_public: Boolean(index),
      approved: true,
      offering_source: "CENTRE_MANAGED",
      offerings,
      profile_data: null,
      sessions: offerings.map((o, i) => ({
        day: "MONDAY",
        start_time: "16:00:00",
        end_time: "18:00:00",
        subject: o.subject,
        level: o.level,
        tutoring_type: o.tutoringType,
        session_id: String(i),
        centre_id: id,
      })),
    }),
  );
  const authPreview = {
    client: null,
    api: new ApiClient(null),
    session: null,
    account: {
      account_id: "preview-owner",
      identity_issuer: null,
      identity_subject: null,
      display_name: "Synthetic preview",
      contact_email: "preview@example.invalid",
      role: "TUITION_CENTRE" as const,
      status: "ACTIVE" as const,
      access_revoked_before: null,
    },
    loading: false,
    needsRegistration: false,
    error: "",
    reloadAccount: async () => {},
    logout: async () => {},
  };
  const value: ReturnType<typeof useCentres> = {
    workspace: { centres: previewCentres, registrations: records },
    queue: records.filter((r) => r.status === "PENDING"),
    review,
    reviewLoading: mode === "loading",
    draft,
    setDraft,
    centreId,
    representative,
    evidence,
    setRepresentative,
    setEvidence,
    reason,
    setReason,
    loading: false,
    busy,
    error:
      mode === "error" && !reason.trim() ? "Example validation warning" : "",
    message: mode === "success" ? "Preview only: saved state." : "",
    fields:
      mode === "error" && !reason.trim()
        ? { decisionReason: "Add a reason to explain the decision." }
        : {},
    notification,
    dismissNotification: () => notify(""),
    importLessons: async () => false,
    lessonMode: view === "lessons",
    canManageLessons: true,
    correction,
    rejectedRegistrations: view === "correction" ? [records[4]!] : [],
    startCorrection: () => {
      setCorrection(records[4]!);
      setCentreId(records[4]!.centre_id);
      setDraft({ ...records[4]!.submitted_profile });
      setRepresentative(records[4]!.representative_name);
      setEvidence(records[4]!.authority_evidence);
      setQuery(records[4]!.submitted_profile.address ?? "");
      return true;
    },
    detailsReady:
      centreDetailsData.safeParse(draft).success &&
      registrationData.safeParse({
        representativeName: representative,
        authorityEvidence: evidence,
      }).success,
    validateDetails: () => true,
    queueOffset: 0,
    addressQuery,
    addressResults: results,
    locationBusy: false,
    locationError: "",
    updateAddress: setQuery,
    lookupAddress: async () => {},
    chooseAddress: async (address) => {
      setDraft({
        ...draft,
        ...address,
        postalCode: address.postalCode ?? "",
        region: "CENTRAL",
      });
      setQuery(address.address);
      setResults([]);
    },
    reload: async () => {},
    page: async () => {},
    begin: (id) => {
      setCorrection(null);
      if (id) setCentreId(id);
      else {
        setCentreId("");
        setDraft({});
        setRepresentative("");
        setEvidence("");
      }
    },
    cancel: () => {},
    save: async (_submit, publish) => {
      if (publish) notify("Preview only: offered lessons published.");
      return true;
    },
    claim: async () => {},
    openReview: async (id) => {
      const registration = records.find((r) => r.registration_id === id);
      if (registration) setReview({ registration, history: [registration] });
    },
    closeReview: () => setReview(null),
    decide: async () => {},
  };
  return (
    <section className="form-preview-scope" data-preview-state={mode}>
      {!new URLSearchParams(location.search).get("state") && <h2>{mode}</h2>}
      <CentreWorkflowContext.Provider value={value}>
        <MemoryRouter
          initialEntries={[
            view === "lessons"
              ? "/workspace/centres/details?centre=synthetic-centre"
              : "/workspace/register/details",
          ]}
        >
          {view === "admin" ? (
            <RegistrationReviewPage />
          ) : view === "lessons" ? (
            <AuthPreviewContext.Provider value={authPreview}>
              <CentreWorkspacePage />
            </AuthPreviewContext.Provider>
          ) : (
            <AuthProvider client={null}>
              <CentreWorkspacePage />
            </AuthProvider>
          )}
        </MemoryRouter>
      </CentreWorkflowContext.Provider>
    </section>
  );
}
function Demo() {
  const query = new URLSearchParams(location.search).get("state");
  return (
    <main className="main-container">
      <p className="preview-disclaimer">
        Synthetic UI preview · no account or database access · not real centre
        records.
      </p>
      {(query
        ? [query]
        : [
            "default",
            "hover",
            "focus",
            "active",
            "disabled",
            "loading",
            "error",
            "success",
          ]
      ).map((mode) => (
        <Preview key={mode} mode={mode} />
      ))}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Demo />);
