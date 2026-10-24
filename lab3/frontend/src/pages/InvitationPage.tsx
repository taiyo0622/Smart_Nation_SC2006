import { Link, useSearchParams } from "react-router-dom";
import {
  InvitationProvider,
  useInvitation,
} from "../contexts/InvitationContext";
import { Notice } from "../components/ui";
import { label } from "../api";
import "../styles.admin-accounts.css";
export function InvitationPage() {
  return (
    <InvitationProvider>
      <InvitationForm />
    </InvitationProvider>
  );
}
function InvitationForm() {
  const s = useInvitation(),
    [params] = useSearchParams();
  return (
    <section className="panel invitation-page">
      <h1>Your account invitation</h1>
      {params.get("error") === "invalid" ? (
        <Notice kind="error">
          This invitation link is invalid or expired. Ask the administrator to
          check it, or sign in if you already completed setup.
        </Notice>
      ) : !s.hasSession ? (
        <p>
          Open the invitation email link to continue with the intended account.
          If you already accepted, sign in instead.
        </p>
      ) : s.loading ? (
        <p role="status">Checking your invitation…</p>
      ) : (
        <>
          {s.error && <Notice kind="error">{s.error}</Notice>}
          {!s.invitation ? (
            <button className="button" onClick={() => void s.load()}>
              Check invitation again
            </button>
          ) : s.complete ? (
            <>
              <h2>Account ready</h2>
              <p>
                {s.invitation.display_name} · {label(s.invitation.role)}
              </p>
              <Link
                className="button primary"
                to={
                  s.invitation.role === "SYSTEM_ADMIN"
                    ? "/admin/accounts"
                    : s.invitation.role === "PARENT"
                      ? "/children"
                      : "/workspace"
                }
              >
                Continue to your account
              </Link>
            </>
          ) : (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void s.accept();
              }}
            >
              <p>
                Welcome, {s.invitation.display_name}. Set up your{" "}
                {label(s.invitation.role)} account for{" "}
                {s.invitation.contact_email}.
              </p>
              {s.passwordDone ? (
                <p>
                  Your password was set. Retry activation to finish; it will not
                  set your password again.
                </p>
              ) : (
                <>
                  <label>
                    Choose password
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={s.password}
                      disabled={s.busy}
                      onChange={(e) => s.edit("password", e.target.value)}
                      aria-describedby="invitation-validation"
                      aria-invalid={!!s.validation}
                    />
                  </label>
                  <label>
                    Confirm password
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={s.confirmation}
                      disabled={s.busy}
                      onChange={(e) => s.edit("confirmation", e.target.value)}
                      aria-describedby="invitation-validation"
                      aria-invalid={!!s.validation}
                    />
                  </label>
                  <p className="fine-print">
                    Use at least 8 characters. Your password is handled by the
                    identity provider.
                  </p>
                </>
              )}
              {s.validation && (
                <p id="invitation-validation" role="alert">
                  {s.validation}
                </p>
              )}
              <button className="button primary" disabled={s.busy}>
                {s.busy
                  ? "Completing setup…"
                  : s.passwordDone
                    ? "Retry activation"
                    : "Set password and accept invitation"}
              </button>
            </form>
          )}
        </>
      )}
      <p>
        <Link to="/auth">Go to sign in</Link> ·{" "}
        <Link to="/">Browse centres</Link>
      </p>
    </section>
  );
}
