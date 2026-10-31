import { randomUUID } from "node:crypto";
/** Synthetic identities used only by the separate E2E server and browser fixture. */
export const authOrigin = "https://identity.e2e.invalid";
export const password = "Synthetic-browser-password-123!";
export const users = {
  parent: {
    id: "11111111-1111-4111-8111-111111111111",
    email: "parent@example.test",
    name: "E2E Parent",
    role: "PARENT",
  },
  centre: {
    id: "22222222-2222-4222-8222-222222222222",
    email: "centre@example.test",
    name: "E2E Centre Owner",
    role: "TUITION_CENTRE",
  },
  admin: {
    id: "33333333-3333-4333-8333-333333333333",
    email: "admin@example.test",
    name: "E2E Administrator",
    role: "SYSTEM_ADMIN",
  },
} as const;
export type TestRole = keyof typeof users;
export function tokenFor(role: TestRole, nonce = "api-fixture") {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
    sub: users[role].id,
    nonce,
    iss: `${authOrigin}/auth/v1`,
    aud: "authenticated",
    exp: 4102444800,
    iat: 1793404800,
    role: "authenticated",
  })}.synthetic_e2e_signature`;
}
export function sessionFor(role: TestRole) {
  const user = users[role];
  return {
    access_token: tokenFor(role, randomUUID()),
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: `synthetic-refresh-${role}`,
    user: {
      id: user.id,
      aud: "authenticated",
      role: "authenticated",
      email: user.email,
      email_confirmed_at: "2026-01-01T00:00:00Z",
      created_at: "2026-01-01T00:00:00Z",
      app_metadata: { provider: "email", providers: ["email"] },
      user_metadata: {},
    },
  };
}
