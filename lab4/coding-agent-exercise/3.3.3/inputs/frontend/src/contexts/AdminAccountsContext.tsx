import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "./AuthContext";
import { ApiError } from "../api";
import type { Account, Role } from "../../../src/domain/types";
import { accountContact } from "../../../src/domain/validation";
import type { CentreIdentityData } from "../../../src/domain/validation";
export type ManagedAccount = Account & {
  updated_at: string;
  registrations?: {
    registrationId: string;
    status: string;
    centreId: string;
  }[];
};
export interface ManagedCentre {
  centre_id: string;
  name: string;
  profile: CentreIdentityData;
}
export interface AccountDetails {
  account: ManagedAccount;
  registrations: {
    registration_id: string;
    centre_id: string;
    status: string;
  }[];
  centres: ManagedCentre[];
}
interface Filters {
  keyword: string;
  role: string;
  status: string;
}
interface Contact {
  displayName: string;
  contactEmail: string;
}
type Confirmation =
  | { kind: "INVITE"; name: string; data: Contact & { role: Role } }
  | {
      kind: "ACTION";
      name: string;
      id: string;
      action: string;
      role?: Role;
      expectedUpdatedAt: string;
    }
  | {
      kind: "TRANSFER";
      name: string;
      centre: ManagedCentre;
      owner: string;
      applicant: string;
      applicantName: string;
      representativeName: string;
      authorityEvidence: string;
    };
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Unable to connect. Retry.";
function useAccountsState() {
  const { api, account, reloadAccount } = useAuth();
  const authReload = useRef(reloadAccount);
  authReload.current = reloadAccount;
  const editDrafts = useRef<Record<string, Contact>>({});
  const allowed =
    account?.role === "SYSTEM_ADMIN" && account.status === "ACTIVE";
  const [rows, setRows] = useState<ManagedAccount[]>([]),
    [filters, setFilters] = useState<Filters>({
      keyword: "",
      role: "",
      status: "",
    }),
    [keyword, setKeyword] = useState("");
  const [options, setOptions] = useState<{
    roles: string[];
    statuses: string[];
    invitationsConfigured?: boolean;
  }>({ roles: [], statuses: [] });
  const [loaded, setLoaded] = useState(false);
  const [deletedId, setDeletedId] = useState("");
  const [loading, setLoading] = useState(false),
    [hasMore, setHasMore] = useState(false),
    [error, setError] = useState("");
  const [detail, setDetail] = useState<AccountDetails | null>(null),
    [detailLoading, setDetailLoading] = useState(false),
    [selectedId, setSelectedId] = useState("");
  const [busy, setBusy] = useState(false),
    [actionError, setActionError] = useState(""),
    [message, setMessage] = useState("");
  const [edit, setEdit] = useState<Contact>({
      displayName: "",
      contactEmail: "",
    }),
    [invite, setInvite] = useState<Contact & { role: Role }>({
      displayName: "",
      contactEmail: "",
      role: "PARENT",
    }),
    [inviting, setInviting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({}),
    [confirmation, setConfirmation] = useState<Confirmation | null>(null),
    [newRole, setNewRole] = useState<Role>("PARENT");
  const [centreId, setCentreId] = useState(""),
    [applicantId, setApplicantId] = useState(""),
    [ownerQuery, setOwnerQuery] = useState(""),
    [candidates, setCandidates] = useState<ManagedAccount[]>([]),
    [candidatesMore, setCandidatesMore] = useState(false),
    [candidateLoading, setCandidateLoading] = useState(false);
  const [representativeName, setRepresentativeName] = useState(""),
    [authorityEvidence, setAuthorityEvidence] = useState("");
  const live = useRef(true),
    generation = useRef(0),
    selection = useRef(0),
    filtersRef = useRef(filters),
    offset = useRef(0),
    busyRef = useRef(false),
    selectedRef = useRef("");
  const ownerGeneration = useRef(0),
    ownerOffset = useRef(0);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      ++generation.current;
      ++selection.current;
      ++ownerGeneration.current;
    };
  }, []);
  const report = useCallback((e: unknown) => {
    if (!live.current) return;
    setActionError(errorText(e));
    if (e instanceof ApiError && [401, 403].includes(e.status)) {
      ++generation.current;
      ++selection.current;
      ++ownerGeneration.current;
      selectedRef.current = "";
      setSelectedId("");
      setRows([]);
      setDetail(null);
      setConfirmation(null);
      setInviting(false);
      setInvite({ displayName: "", contactEmail: "", role: "PARENT" });
      setEdit({ displayName: "", contactEmail: "" });
      editDrafts.current = {};
      void authReload.current();
    }
  }, []);
  // reloadAccount is intentionally not a dependency of request callbacks: Auth supplies the current identity scope via the keyed provider.
  const load = useCallback(
    async (more = false, next = filtersRef.current) => {
      if (!allowed) return;
      const epoch = ++generation.current;
      setLoading(true);
      setError("");
      try {
        let chosen = { ...next };
        let opt: {
          roles: string[];
          statuses: string[];
          invitationsConfigured?: boolean;
        };
        for (let attempt = 0; ; attempt++) {
          const q = new URLSearchParams(
            Object.entries(chosen).filter(([, v]) => v),
          );
          opt = await api.request(`/admin/accounts/options?${q}`, {}, true);
          if (!live.current || epoch !== generation.current) return;
          const normal = {
            ...chosen,
            role:
              chosen.role && !opt.roles.includes(chosen.role)
                ? ""
                : chosen.role,
            status:
              chosen.status && !opt.statuses.includes(chosen.status)
                ? ""
                : chosen.status,
          };
          if (
            attempt >= 1 ||
            (normal.role === chosen.role && normal.status === chosen.status)
          )
            break;
          chosen = normal;
        }
        const start =
          more && JSON.stringify(chosen) === JSON.stringify(filtersRef.current)
            ? offset.current
            : 0;
        const q = new URLSearchParams(
          Object.entries(chosen).filter(([, value]) => value),
        );
        q.set("limit", "50");
        q.set("offset", String(start));
        const result = await api.request<ManagedAccount[]>(
          `/admin/accounts?${q}`,
          {},
          true,
        );
        if (!live.current || epoch !== generation.current) return;
        filtersRef.current = chosen;
        setFilters(chosen);
        setOptions(opt!);
        offset.current = start + result.length;
        setLoaded(true);
        setHasMore(result.length === 50);
        setRows((previous) => [
          ...new Map(
            [...(start ? previous : []), ...result].map((a) => [
              a.account_id,
              a,
            ]),
          ).values(),
        ]);
      } catch (e) {
        if (live.current && epoch === generation.current) {
          setError(errorText(e));
          if (e instanceof ApiError && [401, 403].includes(e.status)) {
            report(e);
          }
        }
      } finally {
        if (live.current && epoch === generation.current) setLoading(false);
      }
    },
    [api, allowed],
  );
  const open = useCallback(
    async (id: string) => {
      if (!allowed) return;
      selectedRef.current = id;
      setSelectedId(id);
      const epoch = ++selection.current;
      setDetail(null);
      setDetailLoading(true);
      setActionError("");
      setMessage("");
      setConfirmation(null);
      setFieldErrors({});
      setInviting(false);
      setCentreId("");
      setApplicantId("");
      setCandidates([]);
      setCandidateLoading(false);
      setRepresentativeName("");
      setAuthorityEvidence("");
      ++ownerGeneration.current;
      try {
        const result = await api.request<AccountDetails>(
          `/admin/accounts/${encodeURIComponent(id)}`,
          {},
          true,
        );
        if (!live.current || epoch !== selection.current) return;
        setDetail(result);
        setEdit(
          editDrafts.current[id] ?? {
            displayName: result.account.display_name,
            contactEmail: result.account.contact_email,
          },
        );
        setNewRole(result.account.role);
      } catch (e) {
        if (live.current && epoch === selection.current) report(e);
      } finally {
        if (live.current && epoch === selection.current)
          setDetailLoading(false);
      }
    },
    [api, allowed],
  );
  const refreshDetail = async (id: string) => {
    const epoch = ++selection.current;
    const result = await api.request<AccountDetails>(
      `/admin/accounts/${encodeURIComponent(id)}`,
      {},
      true,
    );
    if (
      live.current &&
      epoch === selection.current &&
      selectedRef.current === id
    ) {
      setDetail(result);
      delete editDrafts.current[id];
      setEdit({
        displayName: result.account.display_name,
        contactEmail: result.account.contact_email,
      });
      setNewRole(result.account.role);
    }
  };
  const validate = (data: Contact, prefix: string) => {
    const result = accountContact.safeParse({
      displayName: data.displayName,
      contactEmail: data.contactEmail,
    });
    const errors: Record<string, string> = {};
    if (!result.success)
      for (const issue of result.error.issues)
        errors[`${prefix}.${String(issue.path[0])}`] = issue.message;
    setFieldErrors(errors);
    return result.success;
  };
  const changeContact = (
    kind: "edit" | "invite",
    field: keyof Contact,
    value: string,
  ) => {
    const next = { ...(kind === "edit" ? edit : invite), [field]: value };
    if (kind === "edit") {
      setEdit(next);
      editDrafts.current[selectedRef.current] = next;
    } else setInvite(next as Contact & { role: Role });
    const key = `${kind}.${field}`;
    if (fieldErrors[key]) {
      const result = accountContact.safeParse({
        displayName: next.displayName,
        contactEmail: next.contactEmail,
      });
      const issue = !result.success
        ? result.error.issues.find((i) => i.path[0] === field)
        : null;
      setFieldErrors((old) => ({ ...old, [key]: issue?.message ?? "" }));
    }
  };
  function clearDeleted(id: string) {
    setDeletedId(id);
    setRows((old) => old.filter((row) => row.account_id !== id));
    delete editDrafts.current[id];
    if (selectedRef.current !== id) return;
    ++selection.current;
    ++ownerGeneration.current;
    selectedRef.current = "";
    setSelectedId("");
    setDetail(null);
    setDetailLoading(false);
    setEdit({ displayName: "", contactEmail: "" });
    setCandidates([]);
    setCentreId("");
    setApplicantId("");
    setRepresentativeName("");
    setAuthorityEvidence("");
    setFieldErrors({});
  }
  async function write(
    work: () => Promise<unknown>,
    success: string,
    id?: string,
    removal = false,
  ) {
    if (!allowed || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      const response = await work();
      if (!live.current) return;
      if (removal && id) {
        const completed = response as
          { deleted?: boolean; accountId?: string } | undefined;
        if (completed?.deleted !== true || completed.accountId !== id)
          throw new Error("Permanent deletion was not confirmed.");
        clearDeleted(id);
      }
      setConfirmation(null);
      setMessage(success);
      if (success.startsWith("Invitation")) {
        setInviting(false);
        setInvite({ displayName: "", contactEmail: "", role: "PARENT" });
      }
      // Read recovery never repeats a completed mutation.
      try {
        await load();
        if (id && selectedRef.current === id) await refreshDetail(id);
      } catch {
        if (live.current)
          setActionError(
            "Change saved. Refresh account details to see the latest state; do not repeat the action.",
          );
      }
      if (id === account?.account_id) void authReload.current();
    } catch (e) {
      if (live.current) {
        setConfirmation(null);
        report(e);
        const uncertainRemoval =
          removal &&
          (!(e instanceof ApiError) ||
            (e.status >= 500 && e.code !== "AUTH_REMOVAL_NOT_CONFIGURED"));
        if (
          uncertainRemoval &&
          (!(e instanceof ApiError) ||
            ![
              "ACCOUNT_AUTH_REMOVAL_PENDING",
              "ACCOUNT_DELETION_PENDING",
            ].includes(e.code))
        ) {
          setActionError(
            "Removal could not be confirmed. Refresh account details; if deletion is pending, explicitly Retry deletion.",
          );
        }
        if (
          uncertainRemoval ||
          (e instanceof ApiError &&
            [
              "ACCOUNT_AUTH_REMOVAL_PENDING",
              "ACCOUNT_DELETION_PENDING",
            ].includes(e.code))
        ) {
          // Recover reads after a committed or uncertain removal; never replay deletion.
          try {
            await load();
            if (id && selectedRef.current === id) await refreshDetail(id);
          } catch (readError) {
            if (
              live.current &&
              readError instanceof ApiError &&
              readError.status === 404 &&
              id
            ) {
              clearDeleted(id);
              setActionError(
                "The application account no longer exists. The removal response was not received; no deletion was automatically retried.",
              );
            } else if (live.current)
              setActionError(
                "Removal is unconfirmed. Refresh account details before explicitly retrying deletion.",
              );
          }
        }
        if (e instanceof ApiError && e.code === "DUPLICATE_ACCOUNT") {
          setActionError("");
          setFieldErrors({
            [inviting ? "invite.contactEmail" : "edit.contactEmail"]: e.message,
          });
        }
      }
    } finally {
      busyRef.current = false;
      if (live.current) setBusy(false);
    }
  }
  async function save() {
    if (!detail || !validate(edit, "edit")) return;
    const a = detail.account;
    await write(
      () =>
        api.request(
          `/admin/accounts/${a.account_id}`,
          {
            method: "PUT",
            body: JSON.stringify({ ...edit, expectedUpdatedAt: a.updated_at }),
          },
          true,
        ),
      "Account details saved.",
      a.account_id,
    );
  }
  function reviewInvite() {
    if (validate(invite, "invite"))
      setConfirmation({
        kind: "INVITE",
        name: invite.displayName,
        data: { ...invite },
      });
  }
  function reviewAction(action: string) {
    if (!detail) return;
    const a = detail.account;
    setConfirmation({
      kind: "ACTION",
      name: a.display_name,
      id: a.account_id,
      action,
      expectedUpdatedAt: a.updated_at,
      ...(action === "CHANGE_ROLE" ? { role: newRole } : {}),
    });
    setActionError("");
  }
  async function findOwners(more = false) {
    const epoch = ++ownerGeneration.current;
    setCandidateLoading(true);
    try {
      const start = more ? ownerOffset.current : 0;
      const q = new URLSearchParams({
        role: "TUITION_CENTRE",
        status: "ACTIVE",
        keyword: ownerQuery,
        limit: "50",
        offset: String(start),
      });
      const result = await api.request<ManagedAccount[]>(
        `/admin/accounts?${q}`,
        {},
        true,
      );
      if (!live.current || epoch !== ownerGeneration.current) return;
      setCandidates((old) => [
        ...new Map(
          [...(more ? old : []), ...result].map((a) => [a.account_id, a]),
        ).values(),
      ]);
      ownerOffset.current = start + result.length;
      setCandidatesMore(result.length === 50);
      if (!more) setApplicantId("");
    } catch (e) {
      if (live.current && epoch === ownerGeneration.current) report(e);
    } finally {
      if (live.current && epoch === ownerGeneration.current)
        setCandidateLoading(false);
    }
  }
  function reviewTransfer() {
    const c = detail?.centres.find((c) => c.centre_id === centreId),
      a = candidates.find((a) => a.account_id === applicantId);
    const errors: Record<string, string> = {};
    if (!c) errors["transfer.centre"] = "Choose an owned centre";
    if (!a || a.account_id === detail?.account.account_id)
      errors["transfer.applicant"] = "Choose a different active centre account";
    if (!representativeName.trim())
      errors["transfer.representative"] = "Enter the representative name";
    if (!authorityEvidence.trim())
      errors["transfer.evidence"] = "Enter authority evidence";
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    setConfirmation({
      kind: "TRANSFER",
      name: c!.name,
      centre: c!,
      owner: detail!.account.account_id,
      applicant: a!.account_id,
      applicantName: a!.display_name,
      representativeName: representativeName.trim(),
      authorityEvidence: authorityEvidence.trim(),
    });
    setActionError("");
  }
  async function confirm() {
    const c = confirmation;
    if (!c) return;
    if (c.kind === "INVITE")
      await write(async () => {
        try {
          return await api.request(
            "/admin/accounts",
            { method: "POST", body: JSON.stringify(c.data) },
            true,
          );
        } catch (e) {
          if (!(e instanceof ApiError) || e.status >= 500)
            throw new Error(
              "Invitation could not be confirmed. Email may already have been sent. Reconcile provider and account status before sending again.",
            );
          throw e;
        }
      }, "Invitation created. Delivery and acceptance remain pending.");
    else if (c.kind === "ACTION")
      await write(
        () =>
          api.request(
            `/admin/accounts/${c.id}/actions`,
            {
              method: "POST",
              body: JSON.stringify({
                action: c.action,
                confirmed: true,
                role: c.role,
                expectedUpdatedAt: c.expectedUpdatedAt,
              }),
            },
            true,
          ),
        c.action === "REMOVE"
          ? "Account and sign-in permanently deleted. Private data removed; shared history anonymised."
          : "Account access updated. Earlier sessions remain revoked.",
        c.id,
        c.action === "REMOVE",
      );
    else
      await write(
        () =>
          api.request(
            `/admin/centres/${c.centre.centre_id}/ownership-transfer`,
            {
              method: "POST",
              body: JSON.stringify({
                applicantId: c.applicant,
                profile: c.centre.profile,
                representativeName: c.representativeName,
                authorityEvidence: c.authorityEvidence,
                confirmed: true,
                expectedOwnerId: c.owner,
              }),
            },
            true,
          ),
        "Transfer proposal submitted for registration review. Ownership is unchanged.",
        c.owner,
      );
  }
  return {
    rows,
    loaded,
    deletedId,
    filters,
    keyword,
    setKeyword,
    options,
    loading,
    hasMore,
    error,
    load,
    open,
    detail,
    detailLoading,
    selectedId,
    busy,
    actionError,
    message,
    edit,
    invite,
    setInvite,
    inviting,
    setInviting,
    fieldErrors,
    changeContact,
    save,
    reviewInvite,
    reviewAction,
    confirmation,
    setConfirmation,
    confirm,
    newRole,
    setNewRole,
    centreId,
    setCentreId,
    applicantId,
    setApplicantId,
    ownerQuery,
    setOwnerQuery,
    candidates,
    candidatesMore,
    candidateLoading,
    findOwners,
    representativeName,
    setRepresentativeName,
    authorityEvidence,
    setAuthorityEvidence,
    reviewTransfer,
    clearFieldError: (key: string) =>
      setFieldErrors((old) => ({ ...old, [key]: "" })),
    cancelEdit: () => {
      if (detail) {
        delete editDrafts.current[detail.account.account_id];
      }
      if (detail)
        setEdit({
          displayName: detail.account.display_name,
          contactEmail: detail.account.contact_email,
        });
      setFieldErrors({});
    },
  };
}
const Context = createContext<ReturnType<typeof useAccountsState> | undefined>(
  undefined,
);
function AdminSession({ children }: { children: ReactNode }) {
  return (
    <Context.Provider value={useAccountsState()}>{children}</Context.Provider>
  );
}
export function AdminAccountsProvider({ children }: { children: ReactNode }) {
  const { account } = useAuth();
  return (
    <AdminSession
      key={`${account?.account_id}:${account?.role}:${account?.status}`}
    >
      {children}
    </AdminSession>
  );
}
export function useAdminAccounts() {
  const state = useContext(Context);
  if (!state)
    throw new Error("useAdminAccounts must be inside AdminAccountsProvider");
  return state;
}
