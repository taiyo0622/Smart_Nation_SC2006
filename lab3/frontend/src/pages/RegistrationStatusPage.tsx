import { useSearchParams } from "react-router-dom";
import { useCentres } from "../contexts/CentreContext";
import { label } from "../api";
import { availableFilterOptions } from "../filterOptions";
import { useEffect } from "react";

export const registrationStatusLabel = (status: string) =>
  status === "DENIED" ? "Rejected" : label(status);

/** Read-only decisions stay separate from the registration form. Each row is an
 * immutable submission version; absent reasons are stated, never invented. */
export function RegistrationStatusPage() {
  const state = useCentres();
  const [params, setParams] = useSearchParams();
  const requested = params.get("status") ?? "ALL";
  const available = availableFilterOptions(
    state.workspace.registrations,
    (r) => r.status,
    ["PENDING", "APPROVED", "DENIED"] as const,
  );
  const filter =
    requested === "ALL" ||
    available.includes(requested as (typeof available)[number])
      ? requested
      : "ALL";
  useEffect(() => {
    if (!state.loading && requested !== filter) setParams({});
  }, [requested, filter, state.loading]);
  const rows = state.workspace.registrations.filter(
    (r) => filter === "ALL" || r.status === filter,
  );
  return (
    <section className="registration-status-page workspace-table-panel">
      <div className="status-heading">
        <div>
          <h2>Registration status</h2>
          <p>Your submitted applications and the decisions made so far.</p>
        </div>
        <button
          disabled={state.busy || state.loading}
          onClick={() => void state.reload()}
        >
          Refresh status
        </button>
      </div>
      <label className="status-filter">
        Show registrations
        <select
          value={filter}
          onChange={(e) =>
            setParams(
              e.target.value === "ALL" ? {} : { status: e.target.value },
            )
          }
        >
          <option value="ALL">All statuses</option>
          {available.map((value) => (
            <option key={value} value={value}>
              {registrationStatusLabel(value)}
            </option>
          ))}
        </select>
      </label>
      <div className="workspace-table-frame">
        <table className="registration-table status-table">
          <caption>Submitted registrations</caption>
          <thead>
            <tr>
              <th scope="col">Centre</th>
              <th scope="col">Status</th>
              <th scope="col">Decision reason</th>
              <th scope="col">Submitted</th>
              <th scope="col">Decided</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.registration_id}>
                <td data-label="Centre">
                  <strong>{r.submitted_profile.name}</strong>
                  <small>
                    Version {r.version} · {label(r.application_type)}
                  </small>
                </td>
                <td data-label="Status">
                  <span
                    className={
                      "registration-status-badge " + r.status.toLowerCase()
                    }
                  >
                    {registrationStatusLabel(r.status)}
                  </span>
                </td>
                <td data-label="Decision reason">
                  {r.decision_reason?.trim() ||
                    (r.status === "PENDING"
                      ? "Awaiting review"
                      : "No reason provided")}
                </td>
                <td data-label="Submitted">
                  <RegistrationDate value={r.submitted_at} />
                </td>
                <td data-label="Decided">
                  <RegistrationDate value={r.decided_at} />
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={5}>
                  {state.loading
                    ? "Loading registrations…"
                    : "No registrations to show yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Separate date and time improve scanning without hiding the actual timestamp. */
function RegistrationDate({ value }: { value: string | null }) {
  if (!value) return <>—</>;
  const date = new Date(value);
  return (
    <time dateTime={value}>
      {date.toLocaleDateString("en-SG", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })}
      <small>
        {date.toLocaleTimeString("en-SG", {
          hour: "2-digit",
          minute: "2-digit",
        })}
      </small>
    </time>
  );
}
