import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { ApiClient, ApiError } from "../api";
import type { Account } from "../types";
import { clearAuthStorage } from "../authStorage";

export interface AuthProviderProps {
  children: ReactNode;
  client: SupabaseClient | null;
}
interface AuthContextValue {
  client: SupabaseClient | null;
  api: ApiClient;
  session: Session | null;
  account: Account | null;
  loading: boolean;
  needsRegistration: boolean;
  error: string;
  reloadAccount(): Promise<void>;
  logout(): Promise<void>;
  logoutEpoch?: number;
}
const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// Dev-only previews inject labelled synthetic UI state. This does not grant API
// authority: Express independently verifies every token and current account role.
export { AuthContext as AuthPreviewContext };

/** Own provider sessions and resolve current local account roles through the backend. */
export function AuthProvider({ children, client }: AuthProviderProps) {
  const api = useMemo(
    () =>
      new ApiClient(client, () => {
        void resolve(null);
        setError("Your session expired. Log in again.");
      }),
    [client],
  );
  const [session, setSession] = useState<Session | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsRegistration, setNeedsRegistration] = useState(false);
  const [error, setError] = useState("");
  const [logoutEpoch, setLogoutEpoch] = useState(0);
  const version = useRef(0);
  const subject = useRef<string | null>(null);

  /** A generation guard prevents old login/account requests overwriting logout state. */
  async function resolve(current: Session | null) {
    const requestVersion = ++version.current;
    const changedIdentity = subject.current !== (current?.user.id ?? null);
    subject.current = current?.user.id ?? null;
    setSession(current);
    setNeedsRegistration(false);
    setError("");
    // Refreshing a token must not erase selected children or in-progress forms.
    if (changedIdentity || !current) {
      setAccount(null);
      setLoading(true);
    }
    try {
      if (current) {
        const response = await api.request<{ account: Account }>(
          "/auth/me",
          {},
          true,
        );
        if (version.current === requestVersion) setAccount(response.account);
      }
    } catch (failure) {
      if (version.current === requestVersion) {
        if (
          failure instanceof ApiError &&
          failure.code === "REGISTRATION_REQUIRED"
        )
          setNeedsRegistration(true);
        else {
          // A temporary refresh/provider outage is recoverable and must not erase
          // the same user's selected child and unsaved preference context. The API
          // still refuses requests until it can validate a current bearer again.
          if (!(
            failure instanceof ApiError &&
            failure.status === 503 &&
            !changedIdentity
          ))
            setAccount(null);
          setError(
            failure instanceof Error
              ? failure.message
              : "Unable to load account",
          );
        }
      }
    } finally {
      if (version.current === requestVersion) setLoading(false);
    }
  }

  useEffect(() => {
    if (!client) {
      setLoading(false);
      return;
    }
    let alive = true;
    const { data } = client.auth.onAuthStateChange((_event, current) => {
      // Leave the SDK callback before calling getSession: this avoids its auth-lock deadlock.
      queueMicrotask(() => {
        if (alive) void resolve(current);
      });
    });
    return () => {
      alive = false;
      ++version.current;
      data.subscription.unsubscribe();
    };
  }, [client, api]);

  async function reloadAccount() {
    await resolve(session);
  }
  /** Revoke the local bearer first; always clear browser session state even on failure. */
  async function logout() {
    setLogoutEpoch((value) => value + 1);
    try {
      if (session) await api.request("/auth/logout", { method: "POST" }, true);
    } finally {
      try {
        const result = await client?.auth.signOut({ scope: "local" });
        if (result?.error) throw result.error;
      } finally {
        // A provider outage must not leave refresh credentials available after reload.
        clearAuthStorage();
        await resolve(null);
      }
    }
  }
  return (
    <AuthContext.Provider
      value={{
        client,
        api,
        session,
        account,
        loading,
        needsRegistration,
        error,
        reloadAccount,
        logout,
        logoutEpoch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be inside AuthProvider");
  return value;
}
