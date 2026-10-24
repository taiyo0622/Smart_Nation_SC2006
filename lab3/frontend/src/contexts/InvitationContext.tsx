import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "./AuthContext";
interface Invitation {
  account_id: string;
  display_name: string;
  contact_email: string;
  role: string;
  status: string;
}
function useInvitationState() {
  const { api, client, session, reloadAccount } = useAuth();
  const [invitation, setInvitation] = useState<Invitation | null>(null),
    [loading, setLoading] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [password, setPassword] = useState(""),
    [confirmation, setConfirmation] = useState(""),
    [passwordDone, setPasswordDone] = useState(false),
    [complete, setComplete] = useState(false),
    [validation, setValidation] = useState("");
  const alive = useRef(true),
    flight = useRef(false),
    generation = useRef(0),
    subject = session?.user.id;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      ++generation.current;
    };
  }, []);
  async function load() {
    const version = ++generation.current;
    if (!session) return;
    setLoading(true);
    setError("");
    try {
      const value = await api.request<Invitation>("/auth/invitation", {}, true);
      if (alive.current && version === generation.current) {
        setInvitation(value);
        setComplete(value.status === "ACTIVE");
      }
    } catch (e) {
      if (alive.current && version === generation.current) {
        setInvitation(null);
        setError(e instanceof Error ? e.message : "Unable to check invitation");
      }
    } finally {
      if (alive.current && version === generation.current) setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, [subject, api]);
  const problem = (p: string, c: string) =>
    p.length < 8
      ? "Use at least 8 characters; the identity provider may require a stronger password."
      : p !== c
        ? "Passwords do not match"
        : "";
  function edit(field: "password" | "confirmation", value: string) {
    if (field === "password") setPassword(value);
    else setConfirmation(value);
    if (validation)
      setValidation(
        problem(
          field === "password" ? value : password,
          field === "confirmation" ? value : confirmation,
        ),
      );
  }
  async function accept() {
    if (
      flight.current ||
      !invitation ||
      invitation.status !== "INVITED" ||
      !client
    )
      return;
    const invalid = passwordDone ? "" : problem(password, confirmation);
    if (invalid) {
      setValidation(invalid);
      return;
    }
    flight.current = true;
    setBusy(true);
    setError("");
    try {
      const before = await client.auth.getSession();
      if (
        before.error ||
        !before.data.session ||
        before.data.session?.user.id !== subject ||
        !alive.current
      )
        throw new Error(
          "Account changed or session expired. Reopen the invitation.",
        );
      const pending = await api.request<Invitation>("/auth/invitation", {
        headers: {
          Authorization: `Bearer ${before.data.session.access_token}`,
        },
      });
      if (!alive.current) return;
      if (pending.account_id !== invitation.account_id)
        throw new Error("Invitation identity changed. Reopen the invitation.");
      if (pending.status === "INVITED" && !passwordDone) {
        const updated = await client.auth.updateUser({ password });
        if (updated.error) throw new Error(updated.error.message);
        if (!alive.current) return;
        setPasswordDone(true);
        setPassword("");
        setConfirmation("");
      }
      const current = await client.auth.getSession();
      if (
        current.error ||
        !current.data.session ||
        current.data.session?.user.id !== subject ||
        !alive.current
      )
        throw new Error(
          "Account changed or session expired. Reopen the invitation.",
        );
      const active = await api.request<Invitation>("/auth/accept-invitation", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${current.data.session.access_token}`,
        },
      });
      if (!alive.current) return;
      if (active.account_id !== invitation.account_id)
        throw new Error("Invitation identity changed");
      setComplete(true);
      setInvitation({ ...invitation, status: "ACTIVE" });
      await reloadAccount();
    } catch (e) {
      if (alive.current)
        setError(
          e instanceof Error
            ? e.message
            : "Unable to accept invitation. Retry activation.",
        );
    } finally {
      flight.current = false;
      if (alive.current) setBusy(false);
    }
  }
  return {
    invitation,
    loading,
    busy,
    error,
    password,
    confirmation,
    passwordDone,
    complete,
    validation,
    edit,
    accept,
    load,
    hasSession: !!session,
  };
}
const Context = createContext<
  ReturnType<typeof useInvitationState> | undefined
>(undefined);
function InvitationSession({ children }: { children: ReactNode }) {
  return (
    <Context.Provider value={useInvitationState()}>{children}</Context.Provider>
  );
}
export function InvitationProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  return (
    <InvitationSession key={session?.user.id ?? "guest"}>
      {children}
    </InvitationSession>
  );
}
export function useInvitation() {
  const state = useContext(Context);
  if (!state)
    throw new Error("useInvitation must be inside InvitationProvider");
  return state;
}
