import { Outlet } from "react-router-dom";
import { RoleGate } from "../components/RoleGate";
import { AdminAccountsProvider } from "../contexts/AdminAccountsContext";

/** Share account filters/drafts between list and detail; release them on exit. */
export function AdminAccountsLayout() {
  return (
    <RoleGate roles={["SYSTEM_ADMIN"]}>
      <AdminAccountsProvider>
        <Outlet />
      </AdminAccountsProvider>
    </RoleGate>
  );
}
