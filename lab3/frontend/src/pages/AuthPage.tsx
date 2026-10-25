import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { GraduationCap, ShieldCheck } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { canResume } from "../authDestination";
import { useAuthNavigation } from "../contexts/AuthNavigationContext";
import { Notice } from "../components/ui";

/** Direct Supabase password flow; local onboarding never offers an administrator role. */
export function AuthPage() {
  const {
    client,
    session,
    account,
    needsRegistration,
    error: accountError,
    loading,
    api,
    reloadAccount,
    logout,
  } = useAuth();
  const [signup, setSignup] = useState(false),
    [busy, setBusy] = useState(false);
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [confirmation, setConfirmation] = useState("");
  const [name, setName] = useState(""),
    [role, setRole] = useState<"PARENT" | "TUITION_CENTRE">("PARENT");
  const [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const navigation = useAuthNavigation();
  const { search } = useLocation();
  const [capturedSearch, setCapturedSearch] = useState<string | null>(null);
  useEffect(() => {
    navigation?.capture(search);
    setCapturedSearch(search);
  }, [search, navigation?.capture]);
  if (account && !loading && !accountError) {
    if (navigation && capturedSearch !== search)
      return <p role="status">Checking return destination…</p>;
    const intent = navigation?.intent;
    const identity = session?.user.id ?? account.account_id;
    const denied =
      intent &&
      (!canResume(intent, account) ||
        (intent.identity && intent.identity !== identity));
    if (navigation?.warning || denied)
      return (
        <section className="panel">
          <h1>Choose where to continue</h1>
          <Notice kind="error">
            {navigation?.warning ||
              "Your current account cannot access that destination."}
          </Notice>
          <Link className="button" to="/" onClick={() => navigation?.clear()}>
            Continue browsing
          </Link>
        </section>
      );
    return (
      <Navigate
        to={
          navigation?.intent?.path ??
          (account.role === "PARENT" ? "/children" : "/workspace")
        }
        replace
      />
    );
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (!client)
        throw new Error("Supabase Auth is not configured on the server");
      if (needsRegistration) {
        await api.request(
          "/auth/register",
          { method: "POST", body: JSON.stringify({ displayName: name, role }) },
          true,
        );
        await reloadAccount();
        return;
      }
      if (signup && password !== confirmation)
        throw new Error("Passwords do not match");
      const response = signup
        ? await client.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: `${window.location.origin}/app/auth` },
          })
        : await client.auth.signInWithPassword({ email, password });
      if (response.error) throw new Error(response.error.message);
      setPassword("");
      setConfirmation("");
      if (signup)
        setMessage(
          "If signup is available for this email, check your inbox to confirm it. Then log in and complete your profile.",
        );
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Account access failed; retry",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-layout">
      <section className="auth-story">
        <span className="eyebrow">More than a place on the map</span>
        <h1>
          The right support.
          <br />
          Their next step.
        </h1>
        <p>
          Find tuition that works for your child, your schedule and your
          journey.
        </p>
        <div className="story-feature">
          <GraduationCap />
          <div>
            <h3>Built around your child</h3>
            <p>Keep profiles, budgets and availability together.</p>
          </div>
        </div>
        <div className="story-feature">
          <ShieldCheck />
          <div>
            <h3>Clear, considered choices</h3>
            <p>See published offerings and platform approval status.</p>
          </div>
        </div>
        <Link to="/">Continue browsing as a guest →</Link>
      </section>
      <section className="panel auth-form">
        <span className="eyebrow">Your TuitionFinder account</span>
        <h2>
          {needsRegistration
            ? "Complete your profile"
            : signup
              ? "Create an account"
              : "Welcome back"}
        </h2>
        <p>
          {needsRegistration
            ? "Your email is verified. Choose how you'll use TuitionFinder."
            : "Email and password authentication, securely handled by Supabase."}
        </p>
        {!client && (
          <Notice kind="error">
            Configure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in the server
            environment.
          </Notice>
        )}
        {navigation?.intent && (
          <Notice>
            After account access, return to your requested screen. No lesson or
            message action will be submitted automatically.
          </Notice>
        )}
        {navigation?.warning && (
          <Notice kind="error">
            {navigation.warning}{" "}
            <Link to="/" onClick={() => navigation.clear()}>
              Continue browsing
            </Link>
          </Notice>
        )}
        {(error || accountError) && (
          <Notice kind="error">{error || accountError}</Notice>
        )}
        {message && <Notice>{message}</Notice>}
        {session && !needsRegistration && accountError ? (
          <button
            onClick={() =>
              void logout().catch((failure) => setError(String(failure)))
            }
          >
            Clear session and try again
          </button>
        ) : (
          <form onSubmit={(event) => void submit(event)}>
            {needsRegistration ? (
              <>
                <label>
                  Display name
                  <input
                    autoComplete="name"
                    required
                    maxLength={64}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>
                <fieldset>
                  <legend>I am joining as a…</legend>
                  <label className="choice">
                    <input
                      type="radio"
                      checked={role === "PARENT"}
                      onChange={() => setRole("PARENT")}
                    />
                    Parent
                  </label>
                  <label className="choice">
                    <input
                      type="radio"
                      checked={role === "TUITION_CENTRE"}
                      onChange={() => setRole("TUITION_CENTRE")}
                    />
                    Tuition centre representative
                  </label>
                </fieldset>
              </>
            ) : (
              <>
                <label>
                  Email address
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={320}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                  />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    autoComplete={signup ? "new-password" : "current-password"}
                    required
                    minLength={signup ? 8 : 1}
                    maxLength={128}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </label>
                {signup && (
                  <label>
                    Confirm password
                    <input
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={confirmation}
                      onChange={(event) => setConfirmation(event.target.value)}
                    />
                  </label>
                )}
              </>
            )}
            <button
              className="primary full"
              disabled={busy || loading || !client}
            >
              {busy || loading
                ? "Please wait…"
                : needsRegistration
                  ? "Create my profile"
                  : signup
                    ? "Register"
                    : "Log in"}
            </button>
          </form>
        )}
        {!needsRegistration && (
          <p className="auth-switch">
            {signup ? "Already have an account?" : "New to TuitionFinder?"}{" "}
            <button
              className="inline-button"
              onClick={() => {
                setSignup(!signup);
                setError("");
                setMessage("");
              }}
            >
              {signup ? "Log in" : "Register"}
            </button>
          </p>
        )}
        <p className="fine-print">
          Centre approval and administrator access are managed separately.
          Signing up does not grant either permission.
        </p>
      </section>
    </div>
  );
}
