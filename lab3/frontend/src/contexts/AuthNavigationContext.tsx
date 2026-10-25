import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import {
  AUTH_RETURN_KEY,
  validDestination,
  validIntent,
  type ReturnIntent,
} from "../authDestination";
import type { Role } from "../../../src/domain/types";

function storedIntent(): ReturnIntent | null {
  try {
    return validIntent(
      JSON.parse(sessionStorage.getItem(AUTH_RETURN_KEY) ?? "null"),
    );
  } catch {
    return null;
  }
}
interface NavigationState {
  intent: ReturnIntent | null;
  warning: string;
  capture(search: string): void;
  clear(): void;
  signingOut: boolean;
  logoutError: string;
  logoutToBrowse(): Promise<void>;
}
const Context = createContext<NavigationState | null>(null);
/** Tab-scoped navigation intent only; providers retain ownership of all private data. */
export function AuthNavigationProvider({ children }: { children: ReactNode }) {
  const {
    account,
    session,
    loading,
    logoutEpoch = 0,
    logout: signOut,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [intent, setIntent] = useState(storedIntent);
  const [warning, setWarning] = useState("");
  const current = useRef(intent);
  const lastIdentity = useRef<string | null>(null);
  const identity = session?.user.id ?? account?.account_id ?? null;
  current.current = intent;
  const clear = useCallback(() => {
    current.current = null;
    setIntent(null);
    setWarning("");
    lastIdentity.current = null;
    try {
      sessionStorage.removeItem(AUTH_RETURN_KEY);
    } catch {
      /* Memory still clears. */
    }
  }, []);
  const logoutToBrowse = useCallback(async () => {
    setSigningOut(true);
    setLogoutError("");
    clear();
    try {
      await signOut();
    } catch (failure) {
      setLogoutError(
        failure instanceof Error
          ? failure.message
          : "Sign-out could not be completed remotely.",
      );
    } finally {
      clear();
      navigate("/", { replace: true });
      setSigningOut(false);
    }
  }, [signOut, clear, navigate]);
  const previousLogout = useRef(logoutEpoch);
  useEffect(() => {
    if (previousLogout.current !== logoutEpoch) clear();
    previousLogout.current = logoutEpoch;
  }, [logoutEpoch, clear]);
  const capture = useCallback((search: string) => {
    const params = new URLSearchParams(search);
    if (!params.has("returnTo")) return;
    const path = validDestination(params.get("returnTo"));
    const role = params.get("returnRole");
    if (
      !path ||
      params.getAll("returnTo").length !== 1 ||
      params.getAll("returnRole").length > 1 ||
      (role !== null &&
        !["PARENT", "TUITION_CENTRE", "SYSTEM_ADMIN"].includes(role))
    ) {
      setIntent(null);
      setWarning(
        "That return destination is unavailable. Continue browsing to choose a new destination.",
      );
      return;
    }
    const previous = validIntent(current.current);
    const next =
      previous?.path === path && previous.role === role
        ? previous
        : {
            path,
            role: role as Role | null,
            createdAt: Date.now(),
            identity: lastIdentity.current,
          };
    current.current = next;
    setWarning("");
    setIntent(next);
  }, []);
  useEffect(() => {
    if (loading) return;
    if (identity) {
      setLogoutError("");
      if (
        (intent?.identity && intent.identity !== identity) ||
        (lastIdentity.current && lastIdentity.current !== identity)
      ) {
        current.current = null;
        setIntent(null);
        setWarning(
          "The account changed. Choose a destination for this account.",
        );
      } else if (intent && !intent.identity) {
        setIntent({ ...intent, identity });
      }
      lastIdentity.current = identity;
    }
  }, [identity, loading, intent]);
  useEffect(() => {
    if (intent) {
      const timer = window.setTimeout(
        () => {
          setIntent(null);
          setWarning(
            "Your return destination expired. Choose it again from the app.",
          );
        },
        Math.max(0, intent.createdAt + 30 * 60 * 1000 - Date.now()),
      );
      try {
        sessionStorage.setItem(AUTH_RETURN_KEY, JSON.stringify(intent));
      } catch {
        /* Memory fallback. */
      }
      return () => window.clearTimeout(timer);
    }
    try {
      sessionStorage.removeItem(AUTH_RETURN_KEY);
    } catch {
      /* Memory fallback. */
    }
  }, [intent]);
  useEffect(() => {
    if (!intent || location.pathname === "/auth") return;
    const path = intent.path.split("?")[0];
    const setup = ["/preferences", "/results"].includes(path!);
    if (
      location.pathname !== path &&
      !(setup && ["/children", "/preferences"].includes(location.pathname))
    )
      clear();
  }, [location.pathname, intent, clear]);
  return (
    <Context.Provider
      value={{
        intent,
        warning,
        capture,
        clear,
        signingOut,
        logoutError,
        logoutToBrowse,
      }}
    >
      {children}
    </Context.Provider>
  );
}
/** Optional for standalone historical previews; production mounts the provider once. */
export const useAuthNavigation = () => useContext(Context);
