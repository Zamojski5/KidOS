import { expect, type Page } from "@playwright/test";

import type { TestUser } from "./api";

export async function expectLoggedIn(page: Page, user: TestUser) {
  await expect(
    page
      .getByRole("button", {
        name: new RegExp(escapeRegExp(user.email.split("@")[0]), "i"),
      })
      .first(),
  ).toBeVisible({ timeout: 15_000 });
}

export async function loginViaUi(
  page: Page,
  user: TestUser,
  redirectPath?: string,
  options?: { rememberMe?: boolean },
) {
  const signInUrl = redirectPath
    ? `/sign-in?redirect=${encodeURIComponent(redirectPath)}`
    : "/sign-in";
  await page.goto(signInUrl);

  const emailInput = page.getByLabel("Adres e-mail");
  if (!(await emailInput.isVisible({ timeout: 15_000 }).catch(() => false))) {
    await expectLoggedIn(page, user);
    return;
  }

  if (await emailInput.isVisible()) {
    await emailInput.fill(user.email);
    await page.getByRole("textbox", { name: "Hasło" }).fill(user.password);
    if (options?.rememberMe) {
      await page.getByRole("checkbox", { name: "Zapamiętaj mnie" }).click();
    }
    await page
      .getByRole("main")
      .getByRole("button", { name: "Zaloguj się", exact: true })
      .click();
  }

  await expect(page).not.toHaveURL(/\/sign-in/);
  await expectLoggedIn(page, user);
}

export async function loginAdminViaUi(
  page: Page,
  admin: TestUser,
  redirectPath = "/admin",
) {
  await page.goto(`/admin/login?redirect=${encodeURIComponent(redirectPath)}`);
  await page.getByLabel("Adres e-mail").fill(admin.email);
  await page.locator("#admin-password").fill(admin.password);
  await page.getByRole("button", { name: "Wejdz do panelu" }).click();
  await expect(page).not.toHaveURL(/\/admin\/login/);
  await expect(
    page.getByText(admin.email).filter({ visible: true }).first(),
  ).toBeVisible({
    timeout: 15_000,
  });
}

export async function gotoAsLoggedIn(page: Page, user: TestUser, path: string) {
  await page.goto(path);
  if (
    await accountButton(page, user)
      .isVisible({ timeout: 5_000 })
      .catch(() => false)
  ) {
    return;
  }

  const loginLink = page.getByRole("link", { name: "Zaloguj się" }).first();
  if (
    page.url().includes("/sign-in") ||
    (await loginLink.isVisible({ timeout: 5_000 }).catch(() => false))
  ) {
    await loginViaUi(page, user, path);
  }
  await expectLoggedIn(page, user);
}

export async function logoutByClearingContext(page: Page) {
  await page.context().clearCookies();
  await page.goto("/sign-in");
}

export async function bookFirstEligibleChildWithMonthlyCheckout(
  page: Page,
  user: TestUser,
  offerId: string,
  childName = "Zosia",
) {
  await startBookingWithPaymentOption(page, user, offerId, /Miesięcznie/, [
    childName,
  ]);
  await expect(
    page.getByRole("heading", { name: "Testowa płatność" }),
  ).toBeVisible();
}

export async function startBookingWithPaymentOption(
  page: Page,
  user: TestUser,
  offerId: string,
  paymentOptionName: RegExp | string,
  childNames: string[],
) {
  await gotoAsLoggedIn(page, user, `/offers/${offerId}`);
  const paymentOption = page.getByRole("button", { name: paymentOptionName });
  await expect(paymentOption).toBeVisible();
  await paymentOption.click();
  for (const childName of childNames) {
    await page.getByRole("button", { name: new RegExp(childName) }).click();
  }
  await page
    .getByRole("button", { name: /Przejdź do płatności|Zarezerwuj i zapłać/ })
    .click();
}

export async function completeE2ECheckout(page: Page, user: TestUser) {
  await page.getByRole("button", { name: "Opłać testowo" }).click();
  await reloginFromRedirectIfNeeded(page, user, "/my-account/bookings");
  await expect(page).toHaveURL(/\/my-account\/bookings/);
}

export async function cancelE2ECheckout(page: Page, user: TestUser) {
  await page.getByRole("button", { name: "Anuluj płatność" }).click();
  await reloginFromRedirectIfNeeded(page, user, "/offers");
  await expect(page).toHaveURL(/\/offers\//);
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function accountButton(page: Page, user: TestUser) {
  return page
    .getByRole("button", {
      name: new RegExp(escapeRegExp(user.email.split("@")[0]), "i"),
    })
    .first();
}

async function reloginFromRedirectIfNeeded(
  page: Page,
  user: TestUser,
  fallbackRedirect: string,
) {
  await page.waitForURL(/\/(sign-in|my-account|offers)/, { timeout: 15_000 });
  if (!page.url().includes("/sign-in")) return;

  const currentUrl = new URL(page.url());
  await loginViaUi(
    page,
    user,
    currentUrl.searchParams.get("redirect") ?? fallbackRedirect,
  );
}
