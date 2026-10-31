import { Outlet } from "react-router-dom";
import { RoleGate } from "../components/RoleGate";
import { CentreProvider } from "../contexts/CentreContext";

/** Mount centre management/review state only within the authorised workspace. */
export function WorkspaceLayout() {
  return (
    <RoleGate roles={["TUITION_CENTRE", "SYSTEM_ADMIN"]}>
      <CentreProvider>
        <Outlet />
      </CentreProvider>
    </RoleGate>
  );
}
