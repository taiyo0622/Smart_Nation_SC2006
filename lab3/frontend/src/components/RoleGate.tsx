import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Notice } from "./ui";
import type { Role } from "../../../src/domain/types";

export interface RoleGateProps {
  children: ReactNode;
  roles: readonly Role[];
}
/** UI access guidance only: every protected API request is independently authorized. */
export function RoleGate({ children, roles }: RoleGateProps) {
  const { account, loading, error } = useAuth();
  if (loading) return <p role="status">Checking your account…</p>;
  if (error)
    return (
      <Notice kind="error">
        {error} <Link to="/auth">Return to account access</Link>
      </Notice>
    );
  if (!account)
    return (
      <Notice>
        <Link to="/auth">Log in or register</Link> to use this feature. Your
        public search is retained.
      </Notice>
    );
  if (!roles.includes(account.role))
    return (
      <Notice>
        This screen is not available for your account role.{" "}
        <Link to="/">Continue browsing</Link>.
      </Notice>
    );
  return children;
}
