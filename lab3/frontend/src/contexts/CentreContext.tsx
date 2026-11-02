import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  centreDetailsDraftData,
  centreDetailsData,
  centreContactEditData,
  lessonDraftData,
  profileData,
  registrationData,
  type ProfileData,
} from "../../../src/domain/validation";
import { useAuth } from "./AuthContext";
import type { TuitionCentre, MapAddress } from "../types";

export interface RegistrationRecord {
  registration_id: string;
  centre_id: string;
  applicant_account_id: string | null;
  application_type: string;
  status: "PENDING" | "APPROVED" | "DENIED";
  version: number;
  submitted_profile: Partial<ProfileData>;
  representative_name: string;
  authority_evidence: string;
  decision_reason: string | null;
  submitted_at: string;
  decided_at: string | null;
}
export interface WorkspaceCentre extends TuitionCentre {
  profile_data: Partial<ProfileData> | null;
}
interface Workspace {
  centres: WorkspaceCentre[];
  registrations: RegistrationRecord[];
}
interface Review {
  registration: RegistrationRecord;
  history: RegistrationRecord[];
}
interface CentreState {
  addressQuery: string;
  addressResults: MapAddress[];
  locationBusy: boolean;
  locationError: string;
  updateAddress(value: string): void;
  lookupAddress(): Promise<void>;
  chooseAddress(value: MapAddress): Promise<void>;
  workspace: Workspace;
  queue: RegistrationRecord[];
  review: Review | null;
  reviewLoading: boolean;
  draft: Partial<ProfileData>;
  centreId: string;
  representative: string;
  evidence: string;
  reason: string;
  setReason(value: string): void;
  setRepresentative(value: string): void;
  setEvidence(value: string): void;
  setDraft(value: Partial<ProfileData>): void;
  loading: boolean;
  busy: boolean;
  error: string;
  message: string;
  notification: string;
  dismissNotification(): void;
  importLessons(sourceId: string, overwrite: boolean): Promise<boolean>;
  fields: Record<string, string>;
  detailsReady: boolean;
  lessonMode: boolean;
  canManageLessons: boolean;
  correction: RegistrationRecord | null;
  rejectedRegistrations: RegistrationRecord[];
  startCorrection(registrationId: string): boolean;
  validateDetails(): boolean;
  reload(): Promise<void>;
  queueOffset: number;
  page(offset: number): Promise<void>;
  begin(id?: string, published?: boolean): void;
  cancel(): void;
  save(submit?: boolean, publish?: boolean): Promise<boolean | void>;
  saveCentreDetails(): Promise<boolean>;
  openReview(id: string): Promise<void>;
  closeReview(): void;
  decide(decision: "APPROVED" | "DENIED"): Promise<void>;
  claim(id: string): Promise<void>;
}
const Context = createContext<CentreState | undefined>(undefined);
export interface CentreProviderProps {
  children: ReactNode;
}

/** Reset private centre/editor/review state by remounting it for each account/role. */
export function CentreProvider({ children }: CentreProviderProps) {
  const { account } = useAuth();
  return (
    <CentreStateProvider
      key={`${account?.account_id ?? "guest"}:${account?.role ?? "guest"}:${account?.status ?? "guest"}`}
    >
      {children}
    </CentreStateProvider>
  );
}

/** Provider owns shared workflow state; pages consume it without actor/draft prop drilling. */
function CentreStateProvider({ children }: CentreProviderProps) {
  const { account, api } = useAuth();
  const [workspace, setWorkspace] = useState<Workspace>({
    centres: [],
    registrations: [],
  });
  const [queue, setQueue] = useState<RegistrationRecord[]>([]),
    [review, setReview] = useState<Review | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [draft, setDraft] = useState<Partial<ProfileData>>({}),
    [centreId, setId] = useState("");
  const [lessonMode, setLessonMode] = useState(false);
  const [correction, setCorrection] = useState<RegistrationRecord | null>(null);
  const [representative, setRepresentative] = useState(""),
    [evidence, setEvidence] = useState("");
  const [reason, setReason] = useState(""),
    [storedFields, setFields] = useState<Record<string, string>>({});
  const [storedError, setError] = useState(""),
    [message, setMessage] = useState("");
  const [notification, setNotification] = useState("");
  const [validation, setValidation] = useState<
    "details" | "detailsDraft" | "lessonDraft" | "publish" | null
  >(null);
  const [loading, setLoading] = useState(
      account?.status === "ACTIVE" &&
        (account.role === "TUITION_CENTRE" || account.role === "SYSTEM_ADMIN"),
    ),
    [busy, setBusy] = useState(false);
  const [queueOffset, setOffset] = useState(0);
  const [addressQuery, setAddressQuery] = useState(""),
    [addressResults, setAddressResults] = useState<MapAddress[]>([]);
  const [locationBusy, setLocationBusy] = useState(false),
    [locationError, setLocationError] = useState("");
  const locations = useRef(0);
  const editVersion = useRef(0);
  const epoch = useRef(0),
    action = useRef(false),
    loads = useRef(0),
    selections = useRef(0);
  const supported =
    account?.status === "ACTIVE" &&
    (account?.role === "TUITION_CENTRE" || account?.role === "SYSTEM_ADMIN");
  const checkedDetails = centreDetailsData.safeParse(draft);
  const checkedAuthority = registrationData.safeParse({
    representativeName: representative,
    authorityEvidence: evidence,
  });
  const detailsReady =
    checkedDetails.success &&
    checkedAuthority.success &&
    !locationBusy &&
    !loading;
  const selectedCentre = workspace.centres.find(
    (c) => c.centre_id === centreId,
  );
  const canManageLessons =
    account?.status === "ACTIVE" &&
    account?.role === "TUITION_CENTRE" &&
    selectedCentre?.approved === true &&
    selectedCentre.owner_account_id === account.account_id;

  /** Only the actor's latest rejected version can start a correction. Do not
   * trust response order or a historical denial after approval/pending review. */
  const latestRegistrations = new Map<string, RegistrationRecord>();
  for (const record of workspace.registrations) {
    if (record.applicant_account_id !== account?.account_id) continue;
    const previous = latestRegistrations.get(record.centre_id);
    if (!previous || record.version > previous.version)
      latestRegistrations.set(record.centre_id, record);
  }
  const rejectedRegistrations =
    account?.status === "ACTIVE" && account.role === "TUITION_CENTRE"
      ? [...latestRegistrations.values()].filter(
          (record) =>
            record.status === "DENIED" &&
            !workspace.registrations.some(
              (r) => r.centre_id === record.centre_id && r.status === "PENDING",
            ) &&
            workspace.centres.some(
              (c) =>
                c.centre_id === record.centre_id &&
                (!c.owner_account_id ||
                  c.owner_account_id === account.account_id),
            ),
        )
      : [];

  // Revalidate only after an attempted save/submit. Resolved issues disappear
  // immediately, while unrelated network/permission failures remain recoverable.
  const publicationCandidate = { ...draft, offerings: draft.offerings ?? [] };
  delete publicationCandidate.feePerMonth;
  const liveCheck =
    validation === "publish"
      ? profileData.safeParse(publicationCandidate)
      : validation === "lessonDraft"
        ? lessonDraftData.safeParse(lessonProjection(draft))
        : validation === "detailsDraft"
          ? centreDetailsDraftData.safeParse(identityProjection(draft))
          : checkedDetails;
  const liveIssues = [
    ...(!liveCheck.success ? liveCheck.error.issues : []),
    ...(validation === "details" && !checkedAuthority.success
      ? checkedAuthority.error.issues
      : []),
  ];
  const fields = validation
    ? Object.fromEntries(
        liveIssues.map((issue) => {
          const key = issue.path.join(".");
          return [key, storedFields[key] ?? issue.message];
        }),
      )
    : Object.fromEntries(
        Object.entries(storedFields).filter(
          ([key]) => key !== "decisionReason" || !reason.trim(),
        ),
      );
  const resolvedValidation =
    validation && !liveIssues.length && !locationBusy && !loading;
  const error =
    (resolvedValidation &&
      (storedError.startsWith("Correct the highlighted") ||
        storedError.startsWith("Complete the required"))) ||
    (storedError === "Enter a decision reason." &&
      (!review || reason.trim())) ||
    (storedError.startsWith("Wait for") && !locationBusy && !loading) ||
    (storedError.startsWith("Only the current approved owner") &&
      canManageLessons)
      ? ""
      : storedError;
  useEffect(() => {
    setMessage("");
  }, [draft, representative, evidence, reason]);

  /** Validate registration identity/authority without requiring future offered lessons. */
  function validateDetails(): boolean {
    setValidation("details");
    const issues = [
      ...(!checkedDetails.success ? checkedDetails.error.issues : []),
      ...(!checkedAuthority.success ? checkedAuthority.error.issues : []),
    ];
    const prompts: Record<string, string> = {
      name: "Enter the centre name.",
      businessIdentifier: "Enter the business registration identifier.",
      contactEmail: "Enter a valid contact email.",
      phoneNumber: "Enter the contact telephone number.",
      representativeName: "Enter the representative name.",
      authorityEvidence:
        "Provide evidence of your authority to manage this centre.",
      address: "Select the matching OneMap address.",
      postalCode: "Select an address with a six-digit postal code.",
      latitude: "Select the matching OneMap address.",
      longitude: "Select the matching OneMap address.",
      region: "Select an address with a mapped official region.",
    };
    setFields(
      Object.fromEntries(
        issues.map((issue) => [
          issue.path.join("."),
          prompts[String(issue.path[0])] ?? issue.message,
        ]),
      ),
    );
    if (locationBusy || loading) {
      setError(
        "Wait for the centre details and address lookup to finish before continuing.",
      );
      return false;
    }
    setError(
      detailsReady
        ? ""
        : "Complete the required centre details before submitting registration.",
    );
    return detailsReady;
  }
  const failure = (value: unknown) => {
    setValidation(null);
    setError(value instanceof Error ? value.message : "Request failed; retry");
  };

  /** Load only the role's private workspace; ignore superseded or unmounted responses. */
  async function reload(offset = queueOffset) {
    if (!supported) return;
    const current = epoch.current,
      load = ++loads.current;
    setLoading(true);
    try {
      if (account?.role === "TUITION_CENTRE") {
        const value = await api.request<Workspace>("/workspace", {}, true);
        if (current === epoch.current && load === loads.current)
          setWorkspace(value);
      } else {
        const value = await api.request<RegistrationRecord[]>(
          `/admin/registrations?limit=100&offset=${offset}`,
          {},
          true,
        );
        if (current === epoch.current && load === loads.current) {
          setQueue(value);
          setOffset(offset);
        }
      }
      if (current === epoch.current && load === loads.current) setError("");
    } catch (value) {
      if (current === epoch.current && load === loads.current) failure(value);
    } finally {
      if (current === epoch.current && load === loads.current)
        setLoading(false);
    }
  }
  useEffect(() => {
    void reload();
    return () => {
      epoch.current++;
    };
  }, []);
  async function page(offset: number) {
    if (!busy && account?.role === "SYSTEM_ADMIN") {
      closeReview();
      await reload(Math.max(0, offset));
    }
  }

  /** Editing location invalidates previously resolved geography; never guess the first result. */
  function updateAddress(value: string) {
    locations.current++;
    setAddressQuery(value);
    setAddressResults([]);
    setLocationBusy(false);
    setLocationError("");
    const next = { ...draft, address: value };
    delete next.latitude;
    delete next.longitude;
    delete next.region;
    delete next.postalCode;
    setDraft(next);
  }
  async function lookupAddress() {
    if (
      addressQuery.trim().length < 2 ||
      (draft.latitude !== undefined && draft.address === addressQuery)
    )
      return;
    const current = epoch.current,
      selected = ++locations.current;
    setLocationBusy(true);
    setLocationError("");
    try {
      const value = await api.request<{ results: MapAddress[] }>(
        `/maps/search?q=${encodeURIComponent(addressQuery.trim())}`,
      );
      if (current === epoch.current && selected === locations.current) {
        setAddressResults(value.results);
        if (!value.results.length)
          setLocationError("No address found. Try the six-digit postal code.");
      }
    } catch (value) {
      if (current === epoch.current && selected === locations.current)
        setLocationError(
          value instanceof Error
            ? value.message
            : "Address lookup failed; retry",
        );
    } finally {
      if (current === epoch.current && selected === locations.current)
        setLocationBusy(false);
    }
  }
  async function chooseAddress(value: MapAddress) {
    const current = epoch.current,
      selected = ++locations.current;
    setLocationBusy(true);
    setLocationError("");
    try {
      const area = await api.request<{ region: ProfileData["region"] | null }>(
        `/maps/region?latitude=${value.latitude}&longitude=${value.longitude}`,
      );
      if (current !== epoch.current || selected !== locations.current) return;
      if (!area.region)
        throw new Error(
          "This address has no mapped official region. Select another result or retry.",
        );
      setDraft((previous) => ({
        ...previous,
        address: value.address,
        ...(value.postalCode ? { postalCode: value.postalCode } : {}),
        latitude: value.latitude,
        longitude: value.longitude,
        region: area.region!,
      }));
      setAddressQuery(value.address);
      setAddressResults([]);
    } catch (error) {
      if (current === epoch.current && selected === locations.current)
        setLocationError(
          error instanceof Error
            ? error.message
            : "Region lookup failed; retry",
        );
    } finally {
      if (current === epoch.current && selected === locations.current)
        setLocationBusy(false);
    }
  }

  /** Initialise an editor from its private draft, or current published local fields. */
  function begin(id = "", published = false) {
    editVersion.current++;
    setCorrection(null);
    const centre = workspace.centres.find((c) => c.centre_id === id);
    if (
      published &&
      (!centre?.approved || centre.owner_account_id !== account?.account_id)
    ) {
      setError(
        "Offered lessons are available only after approval, to the current owner.",
      );
      return;
    }
    const saved = published
      ? lessonProjection(centre?.profile_data ?? {})
      : centre?.profile_data;
    const source: Partial<ProfileData> = centre
      ? {
          ...(centre.place_id ? { placeId: centre.place_id } : {}),
          ...(centre.business_identifier
            ? { businessIdentifier: centre.business_identifier }
            : {}),
          ...(centre.name ? { name: centre.name } : {}),
          ...(centre.address ? { address: centre.address } : {}),
          ...(centre.postal_code ? { postalCode: centre.postal_code } : {}),
          ...(centre.latitude !== null
            ? { latitude: Number(centre.latitude) }
            : {}),
          ...(centre.longitude !== null
            ? { longitude: Number(centre.longitude) }
            : {}),
          ...(typeof centre.contact_email === "string"
            ? { contactEmail: centre.contact_email }
            : {}),
          ...(typeof centre.phone_number === "string"
            ? { phoneNumber: centre.phone_number }
            : {}),
          ...(typeof centre.description === "string"
            ? { description: centre.description }
            : {}),
          ...(centre.opening_hours && typeof centre.opening_hours === "object"
            ? { openingHours: centre.opening_hours as Record<string, unknown> }
            : {}),
          ...(centre.region
            ? { region: centre.region as ProfileData["region"] }
            : {}),
          ...(centre.fee_per_month !== null
            ? { feePerMonth: centre.fee_per_month }
            : {}),
          ...(centre.offerings?.length ? { offerings: centre.offerings } : {}),
          ...(centre.levels_offered.length
            ? {
                levelsOffered:
                  centre.levels_offered as ProfileData["levelsOffered"],
              }
            : {}),
          ...(centre.subjects_offered.length
            ? {
                subjectsOffered:
                  centre.subjects_offered as ProfileData["subjectsOffered"],
              }
            : {}),
          ...(centre.sessions.length
            ? {
                sessions: centre.sessions.map((s) => ({
                  sessionId: s.session_id,
                  day: s.day,
                  startTime: s.start_time.slice(0, 5),
                  endTime: s.end_time.slice(0, 5),
                  subject: s.subject,
                  level: s.level,
                  ...(s.tutoring_type ? { tutoringType: s.tutoring_type } : {}),
                })) as ProfileData["sessions"],
              }
            : {}),
          ...saved,
          ...(saved?.sessions
            ? {
                sessions: saved.sessions.map((s) => {
                  const original = centre.sessions.find(
                    (p) =>
                      s.sessionId === p.session_id ||
                      (!s.sessionId &&
                        s.day === p.day &&
                        s.subject === p.subject &&
                        s.level === p.level &&
                        s.startTime === p.start_time.slice(0, 5) &&
                        s.endTime === p.end_time.slice(0, 5) &&
                        (s.tutoringType ?? null) === (p.tutoring_type ?? null)),
                  );
                  return {
                    ...s,
                    ...(original ? { sessionId: original.session_id } : {}),
                  };
                }),
              }
            : {}),
        }
      : {};
    // Registration loads details only. Lesson management always uses approved live
    // identity plus saved lesson keys, never a pending identity-change proposal.
    const identity = identityProjection(source);
    const next = published
      ? {
          ...identity,
          ...lessonProjection(source),
        }
      : identity;
    setId(id);
    setLessonMode(published);
    setDraft(next);
    locations.current++;
    setAddressQuery(next.address ?? "");
    setAddressResults([]);
    setLocationBusy(false);
    setLocationError("");
    setFields({});
    setValidation(null);
    setError("");
    setMessage("");
    const latest = workspace.registrations.find((r) => r.centre_id === id);
    setRepresentative(latest?.representative_name ?? "");
    setEvidence(latest?.authority_evidence ?? "");
  }
  function cancel() {
    begin();
  }

  /** Copy immutable evidence into a fresh working form, not the prior saved buffer.
   * Retain the centre ID so the existing server path creates a new version of this
   * application instead of creating a duplicate centre. Historical lessons stay out. */
  function startCorrection(registrationId: string): boolean {
    if (busy || loading) return false;
    const selected = rejectedRegistrations.find(
      (r) => r.registration_id === registrationId,
    );
    if (!selected) {
      setError(
        "This rejected registration is no longer available for correction. Refresh registration status.",
      );
      return false;
    }
    begin(selected.centre_id);
    const details = identityProjection(
      structuredClone(selected.submitted_profile),
    );
    setDraft(details);
    setAddressQuery(details.address ?? "");
    setRepresentative(selected.representative_name);
    setEvidence(selected.authority_evidence);
    setCorrection(selected);
    return true;
  }

  /** Validate before writing. Submission follows a saved draft but never grants approval. */
  async function save(submit = false, publish = false) {
    if (action.current || account?.role !== "TUITION_CENTRE") return;
    if (
      submit &&
      correction &&
      !rejectedRegistrations.some(
        (r) => r.registration_id === correction.registration_id,
      )
    ) {
      setError(
        "This application can no longer be resubmitted. Its review status or ownership changed. Your edits are still shown; refresh registration status.",
      );
      return false;
    }
    if (publish) setNotification("");
    if ((lessonMode || publish) && !canManageLessons) {
      setError(
        "Only the current approved owner may manage offered lessons. Refresh your registration status.",
      );
      return false;
    }
    if (locationBusy) {
      setError("Wait for the address lookup to finish before saving.");
      return;
    }
    setFields({});
    setValidation(null);
    setError("");
    setMessage("");
    // Empty optional collections mean an incomplete draft, not a published offering.
    const candidate =
      lessonMode || publish ? { ...draft } : identityProjection(draft);
    if (publish) {
      if (!candidate.offerings?.length) candidate.offerings = [];
      delete candidate.feePerMonth;
    }
    const parsed = publish
      ? profileData.safeParse(candidate)
      : lessonMode
        ? lessonDraftData.safeParse(lessonProjection(candidate))
        : (submit ? centreDetailsData : centreDetailsDraftData).safeParse(
            candidate,
          );
    const authority = registrationData.safeParse({
      representativeName: representative,
      authorityEvidence: evidence,
    });
    if (!parsed.success || (submit && !authority.success)) {
      setValidation(
        publish
          ? "publish"
          : lessonMode
            ? "lessonDraft"
            : submit
              ? "details"
              : "detailsDraft",
      );
      const issues = [
        ...(!parsed.success ? parsed.error.issues : []),
        ...(submit && !authority.success ? authority.error.issues : []),
      ];
      setFields(
        Object.fromEntries(issues.map((i) => [i.path.join("."), i.message])),
      );
      setError("Correct the highlighted fields. Your draft has been retained.");
      return;
    }
    action.current = true;
    setBusy(true);
    const current = epoch.current;
    try {
      if (publish) {
        const published = await api.request<TuitionCentre>(
          `/workspace/${centreId}/profile`,
          { method: "PUT", body: JSON.stringify(parsed.data) },
          true,
        );
        if (current !== epoch.current) return;
        // A newly published slot now has a stable server identity. Keep it in the
        // working buffer so the next timetable edit updates the same saved lesson.
        if (published.sessions)
          setDraft((previous) => ({
            ...previous,
            sessions:
              previous.sessions?.map((s) => {
                const saved = published.sessions.find(
                  (p) =>
                    p.session_id === s.sessionId ||
                    (!s.sessionId &&
                      p.day === s.day &&
                      p.subject === s.subject &&
                      p.level === s.level &&
                      p.start_time.slice(0, 5) === s.startTime &&
                      p.end_time.slice(0, 5) === s.endTime &&
                      (p.tutoring_type ?? null) === (s.tutoringType ?? null)),
                );
                return saved ? { ...s, sessionId: saved.session_id } : s;
              }) ?? [],
          }));
      } else if (lessonMode) {
        await api.request(
          `/workspace/${centreId}/lessons/draft`,
          { method: "PUT", body: JSON.stringify(parsed.data) },
          true,
        );
      } else {
        const saved = await api.request<{ centre_id: string }>(
          centreId ? `/workspace/${centreId}/draft` : "/workspace/drafts",
          {
            method: centreId ? "PUT" : "POST",
            body: JSON.stringify(
              centreId ? parsed.data : { profile: parsed.data },
            ),
          },
          true,
        );
        if (current !== epoch.current) return;
        setId(saved.centre_id);
        if (submit)
          await api.request(
            `/workspace/${saved.centre_id}/submit`,
            {
              method: "POST",
              body: JSON.stringify({
                representativeName: representative,
                authorityEvidence: evidence,
              }),
            },
            true,
          );
      }
      if (current !== epoch.current) return;
      if (publish)
        setNotification(
          selectedCentre?.is_public
            ? "Offered lessons updated. Your centre remains visible to parents."
            : "Offered lessons published. Your centre is now visible to parents.",
        );
      setMessage(
        publish
          ? ""
          : submit
            ? "Submitted for administrator review. No approval badge or messaging is granted yet."
            : lessonMode
              ? "Private lesson draft saved. Public lessons are unchanged."
              : "Private details draft saved.",
      );
      await reload();
      return current === epoch.current;
    } catch (value) {
      if (current === epoch.current) failure(value);
    } finally {
      if (current === epoch.current) {
        action.current = false;
        setBusy(false);
      }
    }
  }

  /** Save approved-owner details independently from registration and lesson publish. */
  async function saveCentreDetails(): Promise<boolean> {
    if (action.current || !canManageLessons || !centreId) return false;
    const parsed = centreContactEditData.safeParse({
      contactEmail: draft.contactEmail,
      phoneNumber: draft.phoneNumber,
      ...(draft.description !== undefined
        ? { description: draft.description }
        : {}),
      ...(draft.openingHours !== undefined
        ? { openingHours: draft.openingHours }
        : {}),
    });
    const issues = parsed.success ? [] : parsed.error.issues;
    setFields(
      Object.fromEntries(
        issues.map((issue) => [issue.path.join("."), issue.message]),
      ),
    );
    if (!parsed.success) {
      setError("Correct the highlighted fields before saving.");
      return false;
    }
    action.current = true;
    setBusy(true);
    const current = epoch.current;
    try {
      await api.request<TuitionCentre>(
        `/workspace/${centreId}/details`,
        { method: "PUT", body: JSON.stringify(parsed.data) },
        true,
      );
      if (current !== epoch.current) return false;
      setError("");
      setFields({});
      setNotification("Centre details updated.");
      await reload();
      return true;
    } catch (value) {
      if (current === epoch.current) failure(value);
      return false;
    } finally {
      if (current === epoch.current) {
        action.current = false;
        setBusy(false);
      }
    }
  }

  /** Import published values only, after refreshing the authenticated workspace.
   * This replaces the entire editable lesson buffer, never identity or live data.
   * The ordinary save/publish endpoints independently recheck destination authority.
   * Session identifiers are deliberately omitted so publication creates local rows. */
  async function importLessons(
    sourceId: string,
    overwrite: boolean,
  ): Promise<boolean> {
    if (action.current || !canManageLessons || sourceId === centreId)
      return false;
    const current = epoch.current;
    const destinationId = centreId;
    const version = editVersion.current;
    action.current = true;
    setBusy(true);
    setError("");
    try {
      const fresh = await api.request<Workspace>("/workspace", {}, true);
      if (current !== epoch.current || version !== editVersion.current)
        return false;
      setWorkspace(fresh);
      const owned = (id: string) =>
        fresh.centres.find(
          (c) =>
            c.centre_id === id &&
            c.approved &&
            c.owner_account_id === account?.account_id,
        );
      const source = owned(sourceId),
        destination = owned(destinationId);
      if (!source || !destination || account?.status !== "ACTIVE")
        throw new Error(
          "Both centres must still be approved and owned by you. Refresh My centres.",
        );
      if (!source.offerings?.length)
        throw new Error(
          "The source centre has no published offered lessons to import.",
        );
      if (
        !overwrite &&
        (destination.offerings?.length ||
          destination.sessions.length ||
          destination.profile_data?.offerings?.length ||
          destination.profile_data?.sessions?.length)
      )
        throw new Error(
          "This centre now has lesson data. Review the overwrite warning and confirm again.",
        );
      const lessons = lessonDraftData.parse({
        offerings: source.offerings,
        levelsOffered: [...new Set(source.offerings.map((o) => o.level))],
        subjectsOffered: [...new Set(source.offerings.map((o) => o.subject))],
        sessions: source.sessions.map((s) => ({
          day: s.day,
          startTime: s.start_time.slice(0, 5),
          endTime: s.end_time.slice(0, 5),
          subject: s.subject,
          level: s.level,
          ...(s.tutoring_type ? { tutoringType: s.tutoring_type } : {}),
        })),
      });
      setDraft((previous) => ({
        ...identityProjection(previous),
        offerings: lessons.offerings ?? [],
        sessions: lessons.sessions ?? [],
        levelsOffered: lessons.levelsOffered ?? [],
        subjectsOffered: lessons.subjectsOffered ?? [],
      }));
      setFields({});
      setValidation(null);
      setMessage(
        "Lessons imported into your unsaved changes. Review them, then publish when ready. Public listings are unchanged.",
      );
      return true;
    } catch (value) {
      if (current === epoch.current) failure(value);
      return false;
    } finally {
      if (current === epoch.current) {
        action.current = false;
        setBusy(false);
      }
    }
  }

  /** Claim only an existing local listing; no Google lookup or automatic verification. */
  async function claim(id: string) {
    if (action.current || account?.role !== "TUITION_CENTRE") return;
    action.current = true;
    setBusy(true);
    const current = epoch.current;
    try {
      const saved = await api.request<{ centre_id: string }>(
        "/workspace/drafts",
        { method: "POST", body: JSON.stringify({ centreId: id, profile: {} }) },
        true,
      );
      if (current !== epoch.current) return;
      const value = await api.request<Workspace>("/workspace", {}, true);
      if (current !== epoch.current) return;
      setWorkspace(value);
      setId(saved.centre_id);
      setDraft(
        value.centres.find((c) => c.centre_id === id)?.profile_data ?? {},
      );
      setMessage(
        "Claim draft created. Select Edit to complete the existing listing's details before review.",
      );
      setError("");
    } catch (value) {
      if (current === epoch.current) failure(value);
    } finally {
      if (current === epoch.current) {
        action.current = false;
        setBusy(false);
      }
    }
  }

  /** Read immutable evidence and history; cancelled/late selections cannot reopen it. */
  async function openReview(id: string) {
    const current = epoch.current,
      selection = ++selections.current;
    setReview(null);
    setReviewLoading(true);
    setFields({});
    setValidation(null);
    setReason("");
    setError("");
    try {
      const value = await api.request<Review>(
        `${account?.role === "SYSTEM_ADMIN" ? "/admin" : "/workspace"}/registrations/${id}`,
        {},
        true,
      );
      if (current === epoch.current && selection === selections.current)
        setReview(value);
    } catch (value) {
      if (current === epoch.current && selection === selections.current)
        failure(value);
    } finally {
      if (current === epoch.current && selection === selections.current)
        setReviewLoading(false);
    }
  }
  function closeReview() {
    selections.current++;
    setReview(null);
    setReviewLoading(false);
    setFields({});
    setReason("");
  }

  /** Send the reviewed version and a required reason; refresh after stale/failed decisions. */
  async function decide(decision: "APPROVED" | "DENIED") {
    if (action.current || account?.role !== "SYSTEM_ADMIN" || !review) return;
    if (!reason.trim()) {
      setFields({
        decisionReason:
          "Enter a reason so the applicant understands this decision.",
      });
      setError("Enter a decision reason.");
      return;
    }
    action.current = true;
    setBusy(true);
    const current = epoch.current;
    try {
      await api.request(
        `/admin/registrations/${review.registration.registration_id}/decision`,
        {
          method: "POST",
          body: JSON.stringify({
            decision,
            reason,
            version: review.registration.version,
          }),
        },
        true,
      );
      if (current !== epoch.current) return;
      closeReview();
      setMessage(`Decision saved: ${decision.toLowerCase()}.`);
      await reload();
    } catch (value) {
      if (current === epoch.current) {
        await reload();
        if (current === epoch.current) {
          closeReview();
          failure(value);
        }
      }
    } finally {
      if (current === epoch.current) {
        action.current = false;
        setBusy(false);
      }
    }
  }
  return (
    <Context.Provider
      value={{
        workspace,
        addressQuery,
        addressResults,
        locationBusy,
        locationError,
        updateAddress,
        lookupAddress,
        chooseAddress,
        queue,
        review,
        reviewLoading,
        draft,
        centreId,
        representative,
        evidence,
        reason,
        setReason,
        setRepresentative,
        setEvidence,
        setDraft,
        loading,
        busy,
        error,
        message,
        notification,
        dismissNotification: () => setNotification(""),
        importLessons,
        fields,
        detailsReady,
        lessonMode,
        canManageLessons,
        correction,
        rejectedRegistrations,
        startCorrection,
        validateDetails,
        reload,
        queueOffset,
        page,
        begin,
        cancel,
        save,
        saveCentreDetails,
        claim,
        openReview,
        closeReview,
        decide,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useCentres(): CentreState {
  const value = useContext(Context);
  if (!value) throw new Error("useCentres must be inside CentreProvider");
  return value;
}
// Dev-only form previews consume UI context without an authenticated backend or mutations.
export { Context as CentreWorkflowContext };

/** Keep the two editors' write sets disjoint even when loading a historical full draft. */
function identityProjection(value: Partial<ProfileData>): Partial<ProfileData> {
  return Object.fromEntries(
    Object.keys(centreDetailsData.shape)
      .filter((key) => key in value)
      .map((key) => [key, value[key as keyof ProfileData]]),
  );
}
function lessonProjection(value: Partial<ProfileData>): Partial<ProfileData> {
  return Object.fromEntries(
    ["offerings", "sessions", "levelsOffered", "subjectsOffered"]
      .filter((key) => key in value)
      .map((key) => [key, value[key as keyof ProfileData]]),
  );
}
