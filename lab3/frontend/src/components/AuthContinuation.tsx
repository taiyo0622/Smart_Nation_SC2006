import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuthNavigation } from "../contexts/AuthNavigationContext";
import { useAuth } from "../contexts/AuthContext";
import { useChildren } from "../contexts/ChildContext";
import { usePreferences } from "../contexts/PreferenceContext";
import { canResume, loginDestination } from "../authDestination";
import type { Role } from "../../../src/domain/types";
import { Notice } from "./ui";

export function LoginLink({
  children,
  className,
  role,
}: {
  children: ReactNode;
  className?: string;
  role?: Role;
}) {
  const location = useLocation();
  return (
    <Link
      {...(className ? { className } : {})}
      to={loginDestination(location.pathname + location.search, role)}
    >
      {children}
    </Link>
  );
}
/** Hallmark component scope: existing notices/buttons; no macrostructure or palette changes. */
export function AuthContinuation() {
  const navigation = useAuthNavigation();
  const { pathname } = useLocation();
  if (navigation?.warning && pathname !== "/auth")
    return (
      <Notice kind="error">
        {navigation.warning}{" "}
        <Link to="/" onClick={() => navigation.clear()}>
          Continue browsing
        </Link>
      </Notice>
    );
  return navigation ? <Continuation navigation={navigation} /> : null;
}
function Continuation({
  navigation,
}: {
  navigation: NonNullable<ReturnType<typeof useAuthNavigation>>;
}) {
  const { account, loading } = useAuth();
  const { selected } = useChildren();
  const preferences = usePreferences();
  const { pathname } = useLocation();
  const intent = navigation?.intent;
  const permitted = !!(account && intent && canResume(intent, account));
  const setup = intent?.path === "/results" || intent?.path === "/preferences";
  const ready =
    !!selected &&
    (intent?.path !== "/results" ||
      (preferences.loaded &&
        !preferences.error &&
        !preferences.preferenceAction &&
        !preferences.dirty));
  useEffect(() => {
    if (
      !loading &&
      permitted &&
      intent &&
      pathname === intent.path.split("?")[0] &&
      (!setup || ready)
    )
      navigation?.clear();
  }, [loading, permitted, intent, pathname, setup, ready, navigation?.clear]);
  if (
    !intent ||
    !setup ||
    !account ||
    loading ||
    !permitted ||
    pathname === "/auth"
  )
    return null;
  const target = !selected
    ? "/children"
    : intent.path === "/results" && !ready
      ? "/preferences"
      : intent.path;
  const same = target === pathname;
  return (
    <Notice>
      <p>
        {!selected
          ? "Add or select a child to continue to your requested screen."
          : !ready
            ? "Save valid preferences for this child to continue to Results."
            : "Your setup is ready. Continue to your requested screen."}
      </p>
      <div className="button-row">
        {same ? (
          <button disabled>Complete setup to continue</button>
        ) : (
          <Link className="button primary" to={target}>
            Continue{" "}
            {target === "/children"
              ? "with a child"
              : target === "/preferences"
                ? "to preferences"
                : "to Results"}
          </Link>
        )}
        <Link className="button" to="/" onClick={() => navigation?.clear()}>
          Cancel and browse
        </Link>
      </div>
    </Notice>
  );
}
