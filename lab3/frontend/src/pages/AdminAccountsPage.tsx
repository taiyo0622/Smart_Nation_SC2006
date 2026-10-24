import { useEffect, useRef } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { roles } from "../../../src/domain/types";
import { useAdminAccounts } from "../contexts/AdminAccountsContext";
import { label } from "../api";
import { Notice } from "../components/ui";
import "../styles.admin-accounts.css";
import "../styles.admin-tables.css";
const accountStatus = (status: string) =>
  status === "REMOVED" ? "Pending deletion" : label(status);

export function AdminAccountsPage() {
  const s = useAdminAccounts();
  useEffect(() => {
    if (!s.loaded) void s.load();
  }, [s.load, s.loaded]);
  return (
    <div className="accounts-workspace">
      <header className="accounts-heading">
        <div>
          <h1>Accounts</h1>
          <p>Manage people, access and centre ownership.</p>
        </div>
        <div className="accounts-actions">
          <button
            className="button secondary"
            disabled={s.loading || s.busy}
            onClick={() => void s.load()}
          >
            Refresh accounts
          </button>
          <button
            className="button primary"
            disabled={
              s.busy || s.loading || s.options.invitationsConfigured === false
            }
            onClick={() => s.setInviting(true)}
          >
            Invite account
          </button>
        </div>
      </header>
      {s.options.invitationsConfigured === false && (
        <Notice>
          Account invitations are unavailable until the invitation service and
          redirect are configured.
        </Notice>
      )}
      {s.error && <Notice kind="error">{s.error}</Notice>}
      {s.actionError && (
        <Notice kind="error">
          {s.actionError}
          {s.selectedId && (
            <button disabled={s.busy} onClick={() => void s.open(s.selectedId)}>
              Refresh selected account
            </button>
          )}
        </Notice>
      )}
      {s.message && <p role="status">{s.message}</p>}
      <form
        className="accounts-filters"
        onSubmit={(e) => {
          e.preventDefault();
          void s.load(false, { ...s.filters, keyword: s.keyword.trim() });
        }}
      >
        <label>
          Search name or contact email
          <input
            value={s.keyword}
            maxLength={160}
            onChange={(e) => s.setKeyword(e.target.value)}
          />
        </label>
        <button className="button" disabled={s.busy || s.loading}>
          Search
        </button>
        <label>
          Role
          <select
            value={s.filters.role}
            disabled={s.busy}
            onChange={(e) =>
              void s.load(false, { ...s.filters, role: e.target.value })
            }
          >
            <option value="">All roles</option>
            {s.options.roles.map((r) => (
              <option key={r} value={r}>
                {label(r)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            value={s.filters.status}
            disabled={s.busy}
            onChange={(e) =>
              void s.load(false, { ...s.filters, status: e.target.value })
            }
          >
            <option value="">All statuses</option>
            {s.options.statuses.map((r) => (
              <option key={r} value={r}>
                {accountStatus(r)}
              </option>
            ))}
          </select>
        </label>
        {(s.filters.keyword || s.filters.role || s.filters.status) && (
          <button
            type="button"
            className="button"
            disabled={s.busy}
            onClick={() => {
              s.setKeyword("");
              void s.load(false, { keyword: "", role: "", status: "" });
            }}
          >
            Clear filters
          </button>
        )}
      </form>
      <div className="accounts-workbench">
        <section
          className="accounts-list"
          aria-label="Account list"
          aria-busy={s.loading}
        >
          <h2>People and access</h2>
          {s.loading && <p role="status">Loading accounts…</p>}
          {!s.loading && !s.rows.length && !s.error && (
            <p>No accounts match these filters.</p>
          )}
          <p className="admin-table-hint">
            Scroll the table to see all columns.
          </p>
          <div
            className="admin-table-frame"
            role="region"
            aria-label="Accounts table"
            tabIndex={0}
          >
            <table className="admin-data-table accounts-table">
              <caption className="sr-only">
                Accounts matching the current filters
              </caption>
              <thead>
                <tr>
                  <th scope="col">Name and contact</th>
                  <th scope="col">Role</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {s.rows.map((row) => (
                  <tr
                    key={row.account_id}
                    data-selected={
                      s.selectedId === row.account_id && !s.inviting
                    }
                  >
                    <th scope="row">
                      <strong>{row.display_name}</strong>
                      <span className="admin-table-secondary">
                        {row.contact_email}
                      </span>
                    </th>
                    <td>{label(row.role)}</td>
                    <td>{accountStatus(row.status)}</td>
                    <td>
                      <Link
                        className="button admin-table-action"
                        to={
                          "/admin/accounts/" +
                          encodeURIComponent(row.account_id)
                        }
                        aria-label={"View account " + row.display_name}
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {s.hasMore && (
            <button
              className="button"
              disabled={s.loading || s.busy}
              onClick={() => void s.load(true)}
            >
              Load more accounts
            </button>
          )}
        </section>
        {s.inviting && <AccountPanel />}
      </div>
      <AccountConfirmation />
    </div>
  );
}
export function AdminAccountPage() {
  const s = useAdminAccounts();
  const { id } = useParams();
  const navigate = useNavigate();
  useEffect(() => {
    if (id) void s.open(id);
  }, [id, s.open]);
  useEffect(() => {
    if (id && s.deletedId === id)
      navigate("/admin/accounts", { replace: true });
  }, [id, s.deletedId, navigate]);
  return (
    <div className="accounts-workspace">
      <header className="accounts-heading">
        <div>
          <h1>Account details</h1>
          <p>Manage this account and its centre registrations.</p>
        </div>
        <Link
          className="button secondary"
          to="/admin/accounts"
          aria-disabled={s.busy}
          onClick={(e) => {
            if (s.busy) e.preventDefault();
          }}
        >
          Back to accounts
        </Link>
      </header>
      {s.actionError && (
        <Notice kind="error">
          {s.actionError}
          <button disabled={s.busy} onClick={() => id && void s.open(id)}>
            Refresh selected account
          </button>
        </Notice>
      )}
      {s.message && <p role="status">{s.message}</p>}
      <AccountPanel />
      <AccountConfirmation />
    </div>
  );
}
function AccountPanel() {
  const s = useAdminAccounts();
  const a = s.detail?.account;
  return (
    <section
      className="accounts-detail"
      aria-label="Account details"
      aria-busy={s.detailLoading}
    >
      {s.inviting ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            s.reviewInvite();
          }}
        >
          <h2>Invite an account</h2>
          <p>
            The recipient sets their own password. Creating a centre account
            does not approve a centre.
          </p>
          <ContactFields kind="invite" />
          <label>
            Invited role
            <select
              value={s.invite.role}
              disabled={s.busy}
              onChange={(e) =>
                s.setInvite({
                  ...s.invite,
                  role: e.target.value as typeof s.invite.role,
                })
              }
            >
              {roles.map((r) => (
                <option key={r} value={r}>
                  {label(r)}
                </option>
              ))}
            </select>
          </label>
          <div className="accounts-actions">
            <button className="button primary" disabled={s.busy}>
              Review invitation
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={s.busy}
              onClick={() => s.setInviting(false)}
            >
              Cancel invitation
            </button>
          </div>
        </form>
      ) : s.detailLoading ? (
        <p role="status">Loading account details…</p>
      ) : !a ? (
        <div className="accounts-placeholder">
          <h2>Account unavailable</h2>
          <p>Refresh this account or return to the account list.</p>
        </div>
      ) : (
        <>
          <header>
            <h2>{a.display_name}</h2>
            <p>
              {label(a.role)} · {accountStatus(a.status)}
            </p>
          </header>
          {a.status === "REMOVED" ? (
            <>
              <Notice>
                Deletion is incomplete and application access is blocked. Retry
                to finish permanent sign-in and private-data deletion. Shared
                history will remain anonymised.
              </Notice>
              <button
                className="button account-danger"
                disabled={s.busy}
                onClick={() => s.reviewAction("REMOVE")}
              >
                Retry deletion
              </button>
            </>
          ) : (
            <>
              <form
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  void s.save();
                }}
              >
                <h3>Contact details</h3>
                <p className="fine-print">
                  This contact email is used by the application. Editing it does
                  not change the Supabase sign-in email or password.
                </p>
                <ContactFields kind="edit" />
                <div className="accounts-actions">
                  <button className="button primary" disabled={s.busy}>
                    Save contact details
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    disabled={s.busy}
                    onClick={s.cancelEdit}
                  >
                    Cancel edits
                  </button>
                </div>
              </form>
              <section className="account-access">
                <h3>Account access</h3>
                <p>
                  Access changes revoke earlier application sessions. Suspending
                  or removing a centre owner disables approval and new
                  messaging.
                </p>
                <div className="accounts-actions">
                  {a.status === "ACTIVE" && (
                    <button
                      className="button secondary"
                      disabled={s.busy}
                      onClick={() => s.reviewAction("SUSPEND")}
                    >
                      Suspend account
                    </button>
                  )}
                  {a.status === "SUSPENDED" && (
                    <button
                      className="button secondary"
                      disabled={s.busy}
                      onClick={() => s.reviewAction("REACTIVATE")}
                    >
                      Reactivate account
                    </button>
                  )}
                  <button
                    className="button account-danger"
                    disabled={s.busy}
                    onClick={() => s.reviewAction("REMOVE")}
                  >
                    Remove account
                  </button>
                </div>
                <label>
                  New role
                  <select
                    value={s.newRole}
                    disabled={s.busy}
                    onChange={(e) =>
                      s.setNewRole(e.target.value as typeof s.newRole)
                    }
                  >
                    {roles.map((r) => (
                      <option key={r} value={r}>
                        {label(r)}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="button secondary"
                  disabled={s.busy || s.newRole === a.role}
                  onClick={() => s.reviewAction("CHANGE_ROLE")}
                >
                  Review role change
                </button>
                <p className="fine-print">
                  Owned centres, child data, saved lessons or historical records
                  can prevent a role change. The server checks these safeguards.
                </p>
              </section>
            </>
          )}
          <section>
            <h3>Centre registrations</h3>
            {!s.detail?.registrations.length ? (
              <p>No associated registrations.</p>
            ) : (
              <ul>
                {s.detail.registrations.map((r) => (
                  <li key={r.registration_id}>
                    {label(r.status)} ·{" "}
                    {s.detail?.centres.find((c) => c.centre_id === r.centre_id)
                      ?.name ?? "Centre registration"}
                  </li>
                ))}
              </ul>
            )}
            <Link to="/workspace">Open registration reviews</Link>
          </section>
          {!!s.detail?.centres.length && (
            <section className="account-transfer">
              <h3>Propose centre ownership transfer</h3>
              <p>
                The current owner stays in place until the new representative’s
                authority is approved through registration review.
              </p>
              <label>
                Owned centre
                <select
                  value={s.centreId}
                  disabled={s.busy}
                  onChange={(e) => {
                    s.setCentreId(e.target.value);
                    if (e.target.value) s.clearFieldError("transfer.centre");
                  }}
                >
                  <option value="">Choose centre</option>
                  {s.detail.centres.map((c) => (
                    <option key={c.centre_id} value={c.centre_id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              {s.centreId && (
                <p>
                  {
                    s.detail.centres.find((c) => c.centre_id === s.centreId)
                      ?.profile.address
                  }
                </p>
              )}
              <label>
                Find a new centre owner
                <input
                  value={s.ownerQuery}
                  maxLength={160}
                  disabled={s.busy}
                  onChange={(e) => s.setOwnerQuery(e.target.value)}
                />
              </label>
              <button
                className="button secondary"
                disabled={s.busy || s.candidateLoading}
                onClick={() => void s.findOwners()}
              >
                Find active centre accounts
              </button>
              <label>
                Proposed new owner
                <select
                  value={s.applicantId}
                  disabled={s.busy}
                  onChange={(e) => {
                    s.setApplicantId(e.target.value);
                    if (e.target.value) s.clearFieldError("transfer.applicant");
                  }}
                >
                  <option value="">Choose active centre account</option>
                  {s.candidates
                    .filter((c) => c.account_id !== a.account_id)
                    .map((c) => (
                      <option key={c.account_id} value={c.account_id}>
                        {c.display_name} · {c.contact_email}
                      </option>
                    ))}
                </select>
              </label>
              {s.candidateLoading && (
                <p role="status">Loading active centre accounts…</p>
              )}

              {s.candidatesMore && (
                <button
                  className="button"
                  disabled={s.candidateLoading || s.busy}
                  onClick={() => void s.findOwners(true)}
                >
                  Load more candidate owners
                </button>
              )}
              <label>
                New representative name
                <input
                  value={s.representativeName}
                  maxLength={160}
                  disabled={s.busy}
                  onChange={(e) => {
                    s.setRepresentativeName(e.target.value);
                    if (e.target.value.trim())
                      s.clearFieldError("transfer.representative");
                  }}
                />
              </label>
              <label>
                Authority evidence
                <textarea
                  value={s.authorityEvidence}
                  maxLength={5000}
                  disabled={s.busy}
                  onChange={(e) => {
                    s.setAuthorityEvidence(e.target.value);
                    if (e.target.value.trim())
                      s.clearFieldError("transfer.evidence");
                  }}
                />
              </label>
              <button
                className="button secondary"
                disabled={s.busy}
                onClick={s.reviewTransfer}
              >
                Review transfer proposal
              </button>
              {Object.entries(s.fieldErrors).some(
                ([key, value]) => key.startsWith("transfer.") && value,
              ) && (
                <div role="alert">
                  {Object.entries(s.fieldErrors)
                    .filter(
                      ([key, value]) => key.startsWith("transfer.") && value,
                    )
                    .map(([key, value]) => (
                      <p className="field-error" key={key}>
                        {value}
                      </p>
                    ))}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </section>
  );
}
function ContactFields({ kind }: { kind: "edit" | "invite" }) {
  const s = useAdminAccounts(),
    value = kind === "edit" ? s.edit : s.invite;
  return (
    <>
      {(
        [
          ["displayName", "Display name"],
          ["contactEmail", "Contact email"],
        ] as const
      ).map(([field, name]) => (
        <label key={field}>
          {name}
          <input
            type={field === "contactEmail" ? "email" : "text"}
            autoComplete={field === "contactEmail" ? "email" : "name"}
            maxLength={field === "contactEmail" ? 320 : 64}
            value={value[field]}
            disabled={s.busy}
            aria-invalid={!!s.fieldErrors[`${kind}.${field}`]}
            aria-describedby={
              s.fieldErrors[`${kind}.${field}`]
                ? `${kind}-${field}-error`
                : undefined
            }
            onChange={(e) => s.changeContact(kind, field, e.target.value)}
          />
          {s.fieldErrors[`${kind}.${field}`] && (
            <span className="field-error" id={`${kind}-${field}-error`}>
              {s.fieldErrors[`${kind}.${field}`]}
            </span>
          )}
        </label>
      ))}
    </>
  );
}
function AccountConfirmation() {
  const s = useAdminAccounts(),
    ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (s.confirmation && !ref.current?.open) ref.current?.showModal();
  }, [s.confirmation]);
  const c = s.confirmation;
  if (!c) return null;
  return (
    <dialog
      ref={ref}
      className="account-confirmation"
      aria-labelledby="account-confirm-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!s.busy) s.setConfirmation(null);
      }}
    >
      <h2 id="account-confirm-title">
        {c.kind === "INVITE"
          ? "Send invitation"
          : c.kind === "TRANSFER"
            ? "Submit transfer proposal"
            : `${label(c.action)} account`}
      </h2>
      <p>
        <strong>{c.name}</strong>
      </p>
      {c.kind === "INVITE" ? (
        <p>
          Send an invitation to {c.data.contactEmail} as {label(c.data.role)}.
          Delivery and activation are separate; this action does not approve a
          centre.
        </p>
      ) : c.kind === "TRANSFER" ? (
        <>
          <p>
            Proposed owner: {c.applicantName}. Representative:{" "}
            {c.representativeName}.
          </p>
          <p>
            {c.centre.profile.businessIdentifier} · {c.centre.profile.address} ·{" "}
            {c.centre.profile.contactEmail}
          </p>
          <p>{c.authorityEvidence}</p>
          <p>
            Ownership and lessons remain unchanged until registration review
            approves this proposal.
          </p>
        </>
      ) : (
        <p>
          {c.action === "CHANGE_ROLE"
            ? `Change the role to ${label(c.role!)}.`
            : c.action === "REMOVE"
              ? "Permanently delete this application account, Supabase sign-in and private data, including children, preferences and saved lessons. Shared messages and registration/audit history remain with account identity removed. Transfer any owned centres first. Deletion cannot be undone; incomplete deletion stays blocked and can be explicitly retried."
              : c.action === "SUSPEND"
                ? "Suspend application access. Centre approval and new messaging may become unavailable."
                : "Reactivate application access. Earlier sessions remain revoked; sign in again."}{" "}
          The server checks current account state, ownership and administrator
          safeguards.
        </p>
      )}
      <div className="accounts-actions">
        <button
          className="button primary"
          disabled={s.busy}
          onClick={() => void s.confirm()}
        >
          {s.busy
            ? "Applying…"
            : c.kind === "INVITE"
              ? "Send invitation"
              : c.kind === "TRANSFER"
                ? "Submit for review"
                : "Confirm change"}
        </button>
        <button
          className="button secondary"
          disabled={s.busy}
          onClick={() => s.setConfirmation(null)}
        >
          Cancel
        </button>
      </div>
    </dialog>
  );
}
