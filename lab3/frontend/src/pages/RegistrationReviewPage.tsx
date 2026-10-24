import { useCentres } from "../contexts/CentreContext";
import { Notice } from "../components/ui";
import { label } from "../api";
import { CentreProfileSummary } from "../components/CentreProfileSummary";
import { ClipboardCheck, RefreshCw } from "lucide-react";
import "../styles.centres.css";
import "../styles.centre-form.css";
import "../styles.workspace-review.css";
import "../styles.admin-tables.css";

/** UI-13 / UC-16: a table queue above the immutable selected record.
 * Review/version/authority rules stay in CentreContext and the existing API controls. */
export function RegistrationReviewPage() {
  const state = useCentres();
  const {
    queue,
    review,
    busy,
    loading,
    reviewLoading,
    error,
    message,
    reason,
  } = state;
  const record = review?.registration;
  const profile = record?.submitted_profile;
  const facts = profile
    ? [
        ["Business identifier", profile.businessIdentifier],
        ["Address", profile.address],
        ["Postal code", profile.postalCode],
        ["Region", profile.region ? label(profile.region) : undefined],
        ["Contact email", profile.contactEmail],
        ["Telephone", profile.phoneNumber],
      ]
    : [];
  return (
    <div className="admin-workspace">
      <header className="review-page-heading">
        <div>
          <h1>Centre registrations</h1>
          <p>
            Review the details and representative authority before making a
            decision.
          </p>
        </div>
        <button disabled={busy || loading} onClick={() => void state.reload()}>
          <RefreshCw size={16} aria-hidden="true" />
          Refresh queue
        </button>
      </header>
      {error && <Notice kind="error">{error}</Notice>}
      {message && <p role="status">{message}</p>}
      <div className="review-workbench">
        <aside
          className="review-queue"
          aria-label="Pending applications"
          aria-busy={loading}
        >
          <div className="review-queue-heading">
            <h2>Awaiting review</h2>
            <span>{queue.length} on this page</span>
          </div>
          {loading && <p role="status">Loading registrations…</p>}
          {!loading && !queue.length && (
            <div className="workspace-empty">
              <ClipboardCheck size={24} aria-hidden="true" />
              <h3>Queue is clear</h3>
              <p>No registrations awaiting review on this page.</p>
            </div>
          )}
          <p className="admin-table-hint">
            Scroll the table to see all columns.
          </p>
          <div
            className="admin-table-frame"
            role="region"
            aria-label="Centre applications table"
            tabIndex={0}
          >
            <table className="admin-data-table applications-table">
              <caption className="sr-only">
                Centre applications awaiting review
              </caption>
              <thead>
                <tr>
                  <th scope="col">Centre and address</th>
                  <th scope="col">Application type</th>
                  <th scope="col">Version</th>
                  <th scope="col">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {queue.map((r) => (
                  <tr
                    key={r.registration_id}
                    data-selected={
                      record?.registration_id === r.registration_id
                    }
                  >
                    <th scope="row">
                      <strong>{r.submitted_profile.name}</strong>
                      <span className="admin-table-secondary">
                        {r.submitted_profile.address}
                      </span>
                    </th>
                    <td>{label(r.application_type)}</td>
                    <td>{r.version}</td>
                    <td>
                      <button
                        className="admin-table-action"
                        aria-current={
                          record?.registration_id === r.registration_id
                            ? "true"
                            : undefined
                        }
                        disabled={busy}
                        aria-label={"Review " + r.submitted_profile.name}
                        onClick={() => void state.openReview(r.registration_id)}
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav className="review-pagination" aria-label="Application pages">
            <button
              disabled={busy || loading || !state.queueOffset}
              onClick={() => void state.page(state.queueOffset - 100)}
            >
              Previous
            </button>
            <span>Page {state.queueOffset / 100 + 1}</span>
            <button
              disabled={busy || loading || queue.length < 100}
              onClick={() => void state.page(state.queueOffset + 100)}
            >
              Next
            </button>
          </nav>
        </aside>
        <section
          className="review-detail"
          aria-label="Selected registration"
          aria-busy={reviewLoading}
        >
          {reviewLoading ? (
            <p role="status">Loading selected submission…</p>
          ) : !record || !profile ? (
            <div className="review-no-selection">
              <ClipboardCheck size={28} aria-hidden="true" />
              <h2>Select a registration</h2>
              <p>
                Choose a centre from the queue to review its submitted details
                and authority evidence.
              </p>
            </div>
          ) : (
            <>
              <header className="review-record-heading">
                <div>
                  <h2>{profile.name}</h2>
                  <p>
                    {label(record.application_type)} · Version {record.version}{" "}
                    · {label(record.status)}
                  </p>
                </div>
                <button disabled={busy} onClick={state.closeReview}>
                  Cancel review
                </button>
              </header>
              <section className="review-section">
                <h3>Centre details</h3>
                <dl className="review-facts">
                  {facts.map(([name, value]) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{value || "Not supplied"}</dd>
                    </div>
                  ))}
                </dl>
                {profile.description && (
                  <p className="evidence">{profile.description}</p>
                )}
                <details className="review-extra">
                  <summary>Location and account details</summary>
                  <dl className="review-facts">
                    <div>
                      <dt>Latitude / longitude</dt>
                      <dd>
                        {profile.latitude}, {profile.longitude}
                      </dd>
                    </div>
                    <div>
                      <dt>Applicant account</dt>
                      <dd>
                        {record.applicant_account_id ?? "Deleted account"}
                      </dd>
                    </div>
                  </dl>
                </details>
              </section>
              <section className="review-section">
                <h3>Representative authority</h3>
                <p className="review-representative">
                  {record.representative_name}
                </p>
                <p className="evidence">{record.authority_evidence}</p>
              </section>
              {profile.sessions !== undefined && (
                <details className="review-extra">
                  <summary>Historical submitted lesson data</summary>
                  <p>
                    Historical evidence only. Identity approval does not publish
                    or replace these lessons.
                  </p>
                  <CentreProfileSummary profile={profile} />
                </details>
              )}
              <details className="review-extra">
                <summary>Registration history</summary>
                <ul>
                  {review!.history.map((r) => (
                    <li key={r.registration_id + ":" + r.version}>
                      Version {r.version} · {label(r.status)} ·{" "}
                      {r.decision_reason ?? "Awaiting decision"}
                    </li>
                  ))}
                </ul>
              </details>
              <form
                className="review-decision"
                noValidate
                onSubmit={(e) => e.preventDefault()}
                aria-busy={busy}
              >
                <h3>Record your decision</h3>
                <label htmlFor="review-reason">Decision reason</label>
                <textarea
                  id="review-reason"
                  maxLength={2000}
                  disabled={busy}
                  aria-required="true"
                  aria-invalid={Boolean(state.fields.decisionReason)}
                  aria-describedby="review-reason-help"
                  value={reason}
                  placeholder="For example: Business details and representative authority confirmed."
                  onChange={(e) => state.setReason(e.target.value)}
                />
                <p
                  id="review-reason-help"
                  className={
                    state.fields.decisionReason ? "field-error" : "review-help"
                  }
                >
                  {state.fields.decisionReason ??
                    "The representative will see this reason with the decision."}
                </p>
                <div className="review-decision-actions">
                  <button
                    className="review-approve"
                    disabled={
                      busy ||
                      record.status !== "PENDING" ||
                      !record.applicant_account_id
                    }
                    onClick={() => void state.decide("APPROVED")}
                  >
                    {busy ? "Saving decision…" : "Approve registration"}
                  </button>
                  <button
                    className="review-reject"
                    disabled={
                      busy ||
                      record.status !== "PENDING" ||
                      !record.applicant_account_id
                    }
                    onClick={() => void state.decide("DENIED")}
                  >
                    Reject registration
                  </button>
                </div>
                <p className="review-help">
                  Approval confirms identity and ownership. A new centre appears
                  publicly only after its owner publishes a complete lesson.
                </p>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
