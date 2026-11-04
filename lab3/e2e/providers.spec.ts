import { test, expect, login, nav } from "./fixtures.js";
import { tokenFor } from "./identity.js";

test("guest: real discovery API renders and shared filters survive account-access navigation", async ({
  page,
  request,
}) => {
  const health = await request.get("/health");
  expect(health.ok()).toBeTruthy();
  await page.goto("/app/");
  await expect(
    page.getByText("2 centres found", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Filters/ }).click();
  await page.getByLabel(/Centre search/).fill("Learning Studio");
  await expect(page.getByText("1 centre found", { exact: true })).toBeVisible();
  await page
    .getByRole("banner")
    .getByRole("link", { name: /Log in \/ Register/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  await nav(page, "Find centres");
  await page.getByRole("button", { name: /^Filters/ }).click();
  await expect(page.getByLabel(/Centre search/)).toHaveValue("Learning Studio");
  await expect(page.getByText("1 centre found", { exact: true })).toBeVisible();
});

test("parent: child creation, preferences, matching and lesson saving persist through real APIs", async ({
  page,
  request,
}) => {
  await login(page, "parent");
  await expect(
    page.getByRole("heading", { name: "Child profiles", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add child", exact: true }).click();
  await page
    .getByLabel("Child's name", { exact: true })
    .fill("Browser Learner");
  await page
    .getByRole("combobox", { name: "Academic level", exact: true })
    .selectOption("P3");
  await page
    .getByRole("checkbox", { name: "Mathematics", exact: true })
    .check();
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Browser Learner", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", {
      name: "Set Browser Learner's preferences",
      exact: true,
    })
    .click();
  await expect(page.getByLabel(/Subject from Browser Learner/)).toBeEnabled();
  // An unrestricted subject search exercises the optional-filter contract.
  await page
    .getByRole("checkbox", { name: "Set a limit", exact: true })
    .uncheck();
  const schedule = page.getByRole("checkbox", {
    name: /Set.*(time|schedule)|Use.*(time|schedule)/i,
  });
  if ((await schedule.count()) === 1) await schedule.uncheck();
  await page.getByRole("button", { name: /Save & find matches/ }).click();
  await expect(
    page.getByRole("heading", { name: "Matching results", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("E2E Learning Studio", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("article")
    .filter({
      has: page.getByRole("heading", {
        name: "E2E Learning Studio",
        exact: true,
      }),
    })
    .getByRole("link", { name: /View centre/ })
    .click();
  await expect(
    page.getByRole("table", { name: "Published lesson timetable" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Add lesson", exact: true })
    .first()
    .click();
  const review = page.getByRole("dialog");
  await expect(
    review.getByRole("checkbox", { name: "Browser Learner", exact: true }),
  ).toBeChecked();
  await review
    .getByRole("button", { name: "Add another lesson first", exact: true })
    .click();
  await nav(page, "Find centres");
  await expect(
    page.getByRole("complementary", { name: "Lesson selection" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Review and save", exact: true })
    .click();
  await review
    .getByRole("button", { name: "Save to shortlist", exact: true })
    .click();
  await nav(page, "Shortlist");
  await expect(
    page.getByText("E2E Learning Studio", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("E2E Learning Studio", { exact: true }),
  ).toBeVisible();
  const saved = await request.get("/api/shortlist/lessons", {
    headers: { Authorization: `Bearer ${tokenFor("parent")}` },
  });
  expect(saved.ok()).toBeTruthy();
  expect((await saved.json()).entries).toHaveLength(1);
  await nav(page, "Results");
  await expect(
    page.getByText("E2E Learning Studio", { exact: true }),
  ).toBeVisible();
});

test("parent: unsaved child drafts reset when reopened and clear on logout", async ({
  page,
}) => {
  await login(page, "parent");
  await page.getByRole("button", { name: "Add child", exact: true }).click();
  await page
    .getByLabel("Child's name", { exact: true })
    .fill("Unsaved private draft");
  await nav(page, "Find centres");
  await page
    .getByRole("combobox", { name: "Selected child", exact: true })
    .selectOption({ label: "Manage children" });
  await expect(
    page.getByRole("heading", { name: "Child profiles", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add child", exact: true }).click();
  await expect(page.getByLabel("Child's name", { exact: true })).toHaveValue(
    "",
  );
  await page
    .getByLabel("Child's name", { exact: true })
    .fill("Unsaved logout draft");
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/$/);
  await login(page, "parent");
  await page.getByRole("button", { name: "Add child", exact: true }).click();
  await expect(page.getByLabel("Child's name", { exact: true })).toHaveValue(
    "",
  );
});

test("conversations: centre details to messages shares drafts and persists a sent enquiry", async ({
  page,
  seed,
}) => {
  await login(page, "parent");
  await page.goto(`/app/centres/${seed.centreId}`);
  await expect(
    page.getByRole("heading", { name: "E2E Learning Studio", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Message centre", exact: true })
    .click();
  await expect(page.getByLabel("Your message", { exact: true })).toBeVisible();
  const thread = page.url();
  await page
    .getByLabel("Your message", { exact: true })
    .fill("Do you offer trial lessons?");
  await nav(page, "Find centres");
  // Browser history returns to the same thread without remounting shared state.
  await page.goBack();
  await expect(page).toHaveURL(thread);
  await expect(page.getByLabel("Your message", { exact: true })).toHaveValue(
    "Do you offer trial lessons?",
  );
  await page.getByRole("button", { name: "Send message", exact: true }).click();
  await expect(
    page.getByText("Do you offer trial lessons?", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("Do you offer trial lessons?", { exact: true }),
  ).toBeVisible();
});

test("admin: account filters survive list/detail, reset on feature exit, and workspace review mounts", async ({
  page,
}) => {
  await login(page, "admin");
  await expect(
    page.getByRole("heading", { name: "Centre registrations", exact: true }),
  ).toBeVisible();
  await nav(page, "Accounts");
  await expect(
    page.getByRole("heading", { name: "Accounts", exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Search name or contact email", { exact: true })
    .fill("E2E Parent");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page
    .getByRole("link", { name: "View account E2E Parent", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Account details", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Back to accounts", exact: true })
    .click();
  await expect(
    page.getByLabel("Search name or contact email", { exact: true }),
  ).toHaveValue("E2E Parent");
  await nav(page, "Find centres");
  await expect(
    page.getByLabel("Search name or contact email", { exact: true }),
  ).toHaveCount(0);
  await nav(page, "Accounts");
  await expect(
    page.getByLabel("Search name or contact email", { exact: true }),
  ).toHaveValue("");
  await expect(
    page.getByRole("link", {
      name: "View account E2E Centre Owner",
      exact: true,
    }),
  ).toBeVisible();
});

test("centre: workspace draft survives its tabs and resets when leaving the feature", async ({
  page,
}) => {
  await login(page, "centre");
  await expect(
    page.getByRole("heading", { name: "Centre workspace", exact: true }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Register centre", exact: true }).click();
  await page
    .getByLabel("Representative name", { exact: true })
    .fill("Unsaved representative");
  await page
    .getByRole("tab", { name: "Registration status", exact: true })
    .click();
  await page.getByRole("tab", { name: "Register centre", exact: true }).click();
  await expect(
    page.getByLabel("Representative name", { exact: true }),
  ).toHaveValue("Unsaved representative");
  await nav(page, "Find centres");
  await nav(page, "My centres");
  await page.getByRole("tab", { name: "Register centre", exact: true }).click();
  await expect(
    page.getByLabel("Representative name", { exact: true }),
  ).toHaveValue("");
  await page.getByRole("tab", { name: "My centres", exact: true }).click();
  await expect(
    page.getByText("E2E Learning Studio", { exact: true }),
  ).toBeVisible();
});

test("access: guest and parent cannot enter admin/workspace routes or use protected APIs", async ({
  page,
  request,
}) => {
  await page.goto("/app/admin/accounts");
  await expect(
    page.getByRole("link", { name: "Log in or register", exact: true }),
  ).toBeVisible();
  const anonymous = await request.get("/api/admin/accounts");
  expect(anonymous.status()).toBe(401);
  await login(page, "parent");
  await page.goto("/app/admin/accounts");
  await expect(
    page.getByText(
      /This screen is not available for your account role or status/,
    ),
  ).toBeVisible();
  await page.goto("/app/workspace");
  await expect(
    page.getByText(
      /This screen is not available for your account role or status/,
    ),
  ).toBeVisible();
  const denied = await request.get("/api/admin/accounts", {
    headers: { Authorization: `Bearer ${tokenFor("parent")}` },
  });
  expect(denied.status()).toBe(403);
});

test("mobile: guest discovery and account-access navigation mount without page overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/");
  await expect(
    page.getByText("2 centres found", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("banner")
    .getByRole("link", { name: /Log in \/ Register/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "Welcome back", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
