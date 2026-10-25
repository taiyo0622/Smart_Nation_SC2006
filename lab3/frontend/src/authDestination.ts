import type { Role } from "../../src/domain/types";

export const AUTH_RETURN_KEY = "tuitionfinder.auth-return";
export const RETURN_LIFETIME = 30 * 60 * 1000;
const roles: Role[] = ["PARENT", "TUITION_CENTRE", "SYSTEM_ADMIN"];
const id = "[A-Za-z0-9_-]+";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Strict router-relative allow-list; never navigate to arbitrary callback input. */
export function validDestination(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 300 || /[%\\#\s]/.test(value))
    return null;
  const [path, query] = value.split("?");
  if (!path || value.split("?").length > 2) return null;
  const known =
    /^(\/|\/children|\/preferences|\/results|\/shortlist(?:\/compare)?|\/messages|\/admin\/accounts|\/workspace(?:\/status|\/centres(?:\/details)?|\/lessons|\/register\/details)?)$/.test(
      path,
    ) ||
    new RegExp(`^/(?:centres|places|messages)/${id}$`).test(path) ||
    new RegExp(`^/admin/accounts/${id}$`).test(path);
  if (!known) return null;
  if (
    query !== undefined &&
    (!/^\/workspace\/(?:centres\/details|lessons)$/.test(path) ||
      !query.startsWith("centre=") ||
      !uuid.test(query.slice(7)))
  )
    return null;
  return value;
}
export function destinationRoles(path: string): readonly Role[] {
  if (/^\/admin\//.test(path)) return ["SYSTEM_ADMIN"];
  if (path === "/workspace") return ["TUITION_CENTRE", "SYSTEM_ADMIN"];
  if (path.startsWith("/workspace/")) return ["TUITION_CENTRE"];
  if (/^\/messages(?:\/|$)/.test(path)) return ["PARENT", "TUITION_CENTRE"];
  if (/^\/(?:children|preferences|results|shortlist)(?:\/|$)/.test(path))
    return ["PARENT"];
  return roles;
}
export function loginDestination(path: string, role?: Role): string {
  const safe = validDestination(path);
  if (!safe) return "/auth";
  const query = new URLSearchParams({ returnTo: safe });
  if (role) query.set("returnRole", role);
  return `/auth?${query}`;
}
export interface ReturnIntent {
  path: string;
  role: Role | null;
  createdAt: number;
  identity: string | null;
}
export function validIntent(
  value: unknown,
  now = Date.now(),
): ReturnIntent | null {
  if (!value || typeof value !== "object") return null;
  const item = value as ReturnIntent;
  return validDestination(item.path) &&
    (item.role === null || roles.includes(item.role)) &&
    typeof item.createdAt === "number" &&
    item.createdAt <= now &&
    now - item.createdAt < RETURN_LIFETIME &&
    (item.identity === null ||
      (typeof item.identity === "string" && item.identity.length < 150))
    ? {
        path: item.path,
        role: item.role,
        createdAt: item.createdAt,
        identity: item.identity,
      }
    : null;
}
export function canResume(
  intent: ReturnIntent,
  account: { role: Role; status: string },
) {
  return (
    account.status === "ACTIVE" &&
    destinationRoles(intent.path).includes(account.role) &&
    (!intent.role || intent.role === account.role)
  );
}
