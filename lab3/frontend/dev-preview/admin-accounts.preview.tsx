import { createRoot } from "react-dom/client";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { AuthPreviewContext } from "../src/contexts/AuthContext";
import { AdminAccountsProvider } from "../src/contexts/AdminAccountsContext";
import {
  AdminAccountsPage,
  AdminAccountPage,
} from "../src/pages/AdminAccountsPage";
import { InvitationPage } from "../src/pages/InvitationPage";
import { RoleGate } from "../src/components/RoleGate";
import { ApiError } from "../src/api";
import "../src/styles.css";
const query = new URLSearchParams(location.search),
  invitePage = query.get("state") === "invitation";
let people = [
  {
    account_id: "admin",
    display_name: "Alex · Administrator",
    contact_email: "alex@example.invalid",
    role: "SYSTEM_ADMIN",
    status: "ACTIVE",
    updated_at: "2026-10-23T08:00:00.123Z",
    registrations: [],
  },
  {
    account_id: "centre",
    display_name: "River Valley Learning",
    contact_email: "centre@example.invalid",
    role: "TUITION_CENTRE",
    status: "ACTIVE",
    updated_at: "2026-10-23T08:00:00.123Z",
    registrations: [
      { registrationId: "registration", status: "APPROVED", centreId: "owned" },
    ],
  },
  {
    account_id: "parent",
    display_name: "Morgan Tan",
    contact_email: "parent@example.invalid",
    role: "PARENT",
    status: "SUSPENDED",
    updated_at: "2026-10-23T08:00:00.123Z",
    registrations: [],
  },
  {
    account_id: "new-owner",
    display_name: "Jamie · Centre representative",
    contact_email: "jamie@example.invalid",
    role: "TUITION_CENTRE",
    status: "ACTIVE",
    updated_at: "2026-10-23T08:00:00.123Z",
    registrations: [],
  },
];
const profile = {
  businessIdentifier: "SYNTHETIC-ONLY",
  name: "River Valley Learning",
  address: "Synthetic centre address",
  postalCode: "238801",
  latitude: 1.3,
  longitude: 103.8,
  region: "CENTRAL",
  contactEmail: "centre@example.invalid",
  phoneNumber: "61234567",
};
let removalFailed = false;
let invited = {
  account_id: "invited",
  display_name: "Invited representative",
  contact_email: "invitee@example.invalid",
  role: "TUITION_CENTRE",
  status: "INVITED",
};
const api = {
  async request(path: string, options?: RequestInit) {
    await new Promise((r) => setTimeout(r, 100));
    if (query.get("state") === "error")
      throw new Error("Synthetic connection failure. Retry.");
    const url = new URL(path, location.origin),
      q = url.searchParams;
    if (url.pathname === "/auth/invitation") return invited;
    if (url.pathname === "/auth/accept-invitation") {
      invited = { ...invited, status: "ACTIVE" };
      return invited;
    }
    if (path.includes("ownership-transfer"))
      return { registration_id: "synthetic-review", status: "PENDING" };
    if (path.startsWith("/admin/accounts/options")) {
      const rows = people.filter(
        (a) =>
          !q.get("keyword") ||
          `${a.display_name} ${a.contact_email}`
            .toLowerCase()
            .includes(q.get("keyword")!.toLowerCase()),
      );
      return {
        roles: [
          ...new Set(
            rows
              .filter((a) => !q.get("status") || a.status === q.get("status"))
              .map((a) => a.role),
          ),
        ],
        statuses: [
          ...new Set(
            rows
              .filter((a) => !q.get("role") || a.role === q.get("role"))
              .map((a) => a.status),
          ),
        ],
      };
    }
    if (url.pathname === "/admin/accounts" && options?.method === "POST") {
      const data = JSON.parse(String(options.body));
      if (people.some((a) => a.contact_email === data.contactEmail))
        throw new ApiError(
          409,
          "DUPLICATE_ACCOUNT",
          "An account already uses this contact email",
        );
      const account = {
        account_id: crypto.randomUUID(),
        display_name: data.displayName,
        contact_email: data.contactEmail,
        role: data.role,
        status: "INVITED",
        updated_at: new Date().toISOString(),
        registrations: [],
      };
      people.push(account);
      return account;
    }
    if (url.pathname === "/admin/accounts")
      return query.get("state") === "empty"
        ? []
        : people.filter(
            (a) =>
              (!q.get("role") || q.get("role") === a.role) &&
              (!q.get("status") || q.get("status") === a.status) &&
              (!q.get("keyword") ||
                `${a.display_name} ${a.contact_email}`
                  .toLowerCase()
                  .includes(q.get("keyword")!.toLowerCase())),
          );
    const id = url.pathname.split("/")[3],
      a = people.find((a) => a.account_id === id)!;
    if (!a) throw new ApiError(404, "ACCOUNT_NOT_FOUND", "Account not found");
    if (options?.method === "PUT") {
      const data = JSON.parse(String(options.body));
      Object.assign(a, {
        display_name: data.displayName,
        contact_email: data.contactEmail,
        updated_at: new Date().toISOString(),
      });
      return a;
    }
    if (options?.method === "POST") {
      const data = JSON.parse(String(options.body));
      if (id === "admin" && ["SUSPEND", "REMOVE"].includes(data.action))
        throw new ApiError(
          409,
          "SELF_ACCESS_CHANGE",
          "Cannot remove or suspend yourself",
        );
      if (data.action === "REMOVE" && id === "centre")
        throw new ApiError(
          409,
          "CENTRE_TRANSFER_REQUIRED",
          "Transfer all owned centres through registration review before deleting this account.",
        );
      if (data.action === "CHANGE_ROLE") a.role = data.role;
      else
        a.status =
          data.action === "SUSPEND"
            ? "SUSPENDED"
            : data.action === "REMOVE"
              ? "REMOVED"
              : "ACTIVE";
      a.updated_at = new Date().toISOString();
      if (
        data.action === "REMOVE" &&
        query.get("state") === "removal-pending" &&
        !removalFailed
      ) {
        removalFailed = true;
        throw new ApiError(
          503,
          "ACCOUNT_AUTH_REMOVAL_PENDING",
          "Application access is removed, but Supabase sign-in deletion is not confirmed. Refresh the account and use Retry deletion.",
        );
      }
      if (data.action === "REMOVE") {
        people.splice(people.indexOf(a), 1);
        return { deleted: true, accountId: id };
      }
      return a;
    }
    return {
      account: a,
      registrations: a.registrations.map((r) => ({
        registration_id: r.registrationId,
        centre_id: r.centreId,
        status: r.status,
      })),
      centres:
        id === "centre"
          ? [{ centre_id: "owned", name: profile.name, profile }]
          : [],
    };
  },
};
const session = { user: { id: "invitee" }, access_token: "synthetic-session" };
const client = {
  auth: {
    getSession: async () => ({ data: { session }, error: null }),
    updateUser: async () => ({ data: { user: session.user }, error: null }),
  },
};
createRoot(document.getElementById("root")!).render(
  <AuthPreviewContext.Provider
    value={
      {
        api,
        client,
        account: invitePage ? null : people[0],
        session: invitePage ? session : null,
        loading: false,
        reloadAccount: async () => {},
      } as never
    }
  >
    <MemoryRouter initialEntries={["/admin/accounts"]}>
      <AdminAccountsProvider>
        <main className="main-container">
          <p className="fine-print">
            Synthetic account preview · no real accounts, emails, provider or
            database access
          </p>
          {invitePage ? (
            <InvitationPage />
          ) : (
            <RoleGate roles={["SYSTEM_ADMIN"]}>
              <Routes>
                <Route path="/admin/accounts" element={<AdminAccountsPage />} />
                <Route
                  path="/admin/accounts/:id"
                  element={<AdminAccountPage />}
                />
              </Routes>
            </RoleGate>
          )}
        </main>
      </AdminAccountsProvider>
    </MemoryRouter>
  </AuthPreviewContext.Provider>,
);
