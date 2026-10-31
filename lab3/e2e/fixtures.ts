import { test as base, expect, type Page } from "@playwright/test";
import {
  authOrigin,
  password,
  sessionFor,
  users,
  type TestRole,
} from "./identity.js";

export interface Seed {
  accounts: Record<TestRole, { account_id: string }>;
  childId: string;
  centreId: string;
  centreIds: string[];
  sessionIds: string[];
}
export const test = base.extend<{ seed: Seed; browserHealth: void }>({
  seed: async ({ request }, use) => {
    const response = await request.post("/__e2e/reset");
    expect(response.ok()).toBeTruthy();
    await use((await response.json()) as Seed);
  },
  browserHealth: [
    async ({ page, seed }, use) => {
      void seed;
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => {
        if (response.url().includes("/api/") && response.status() >= 500)
          errors.push(
            `${response.status()} ${new URL(response.url()).pathname}`,
          );
      });
      // Only the external identity service and decorative map tiles are intercepted.
      // All /api requests use the real Express application and isolated SQL database.
      await page.route(`${authOrigin}/**`, async (route) => {
        const request = route.request();
        const headers = {
          "access-control-allow-origin": new URL(page.url()).origin,
          "access-control-allow-headers": "*",
          "access-control-allow-methods": "GET, POST, OPTIONS",
        };
        if (request.method() === "OPTIONS")
          return route.fulfill({ status: 204, headers });
        const url = new URL(request.url());
        if (url.pathname.endsWith("/logout"))
          return route.fulfill({ status: 204, headers });
        const body = request.postDataJSON() as {
          email?: string;
          password?: string;
          refresh_token?: string;
        } | null;
        const role = (Object.keys(users) as TestRole[]).find(
          (key) =>
            users[key].email === body?.email ||
            body?.refresh_token === `synthetic-refresh-${key}`,
        );
        if (!role || (body?.email && body.password !== password))
          return route.fulfill({
            status: 400,
            headers,
            json: {
              error: "invalid_grant",
              error_description: "Invalid synthetic credentials",
            },
          });
        return route.fulfill({ status: 200, headers, json: sessionFor(role) });
      });
      await page.route("https://www.onemap.gov.sg/**", (route) =>
        route.fulfill({
          status: 200,
          contentType: "image/png",
          body: Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1sAAAAASUVORK5CYII=",
            "base64",
          ),
        }),
      );
      await use();
      expect(
        errors,
        "No uncaught browser errors or API server failures",
      ).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };
export async function login(page: Page, role: TestRole) {
  await page.goto("/app/auth");
  await page
    .getByLabel("Email address", { exact: true })
    .fill(users[role].email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Log out", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".account-nav")).toContainText(users[role].name);
}
export async function nav(page: Page, name: string) {
  const link = page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name, exact: true });
  const href = await link.getAttribute("href");
  expect(href).toBeTruthy();
  await link.click();
  await expect(page).toHaveURL(new URL(href!, page.url()).href);
  // Discovery is lazy-loaded. Commit this route before callers navigate away
  // again, so feature-exit assertions exercise a real unmount on slower runners.
  if (name === "Find centres") {
    await expect(
      page.getByRole("heading", { name: "Find their next step.", exact: true }),
    ).toBeVisible();
  }
}
