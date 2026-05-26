import { expect, test } from "@playwright/test";

import {
  completeMonthlyBookingByApi,
  createOrganizerShellFixture,
  createRecurringOfferFixture,
  expectCustomerAggregate,
  getE2EInvitationTokenByEmail,
  uniqueRunId,
} from "../helpers/api";
import { gotoAsLoggedIn, loginViaUi } from "../helpers/ui";

const frontendURL = process.env.E2E_FRONTEND_URL ?? "http://127.0.0.1:13000";

test.describe("KidOS E2E: regresje operacyjne organizacji", () => {
  test("zapamiętaj mnie trzyma sesję organizatora po odtworzeniu kontekstu", async ({
    browser,
    page,
    request,
  }) => {
    const workspace = await createOrganizerShellFixture(request, uniqueRunId());

    await loginViaUi(page, workspace.organizer, "/dashboard", {
      rememberMe: true,
    });
    await expect(page.getByRole("heading", { name: "Panel operacyjny" })).toBeVisible();

    const cookies = await page.context().cookies();
    const uiCookie = cookies.find((cookie) => cookie.name === "kiddosy_logged_in");
    const refreshCookie = cookies.find(
      (cookie) => cookie.name === "kiddosy_refresh_token",
    );
    expect(uiCookie?.expires, "persistent UI login cookie").toBeGreaterThan(
      Math.floor(Date.now() / 1000),
    );
    expect(
      refreshCookie?.expires,
      "persistent backend refresh cookie",
    ).toBeGreaterThan(Math.floor(Date.now() / 1000));

    const storageState = await page.context().storageState();
    const rememberedContext = await browser.newContext({
      baseURL: frontendURL,
      storageState,
    });
    const rememberedPage = await rememberedContext.newPage();
    await rememberedPage.goto("/dashboard");
    await expect(
      rememberedPage.getByRole("heading", { name: "Panel operacyjny" }),
    ).toBeVisible();
    await expect(
      rememberedPage.getByText(workspace.orgName).filter({ visible: true }).first(),
    ).toBeVisible();
    await rememberedContext.close();
  });

  test("infrastruktura, personel i dashboard reagują na dodanie lokalizacji, sali, prowadzącego oraz zaproszenie", async ({
    browser,
    page,
    request,
  }) => {
    const runId = uniqueRunId();
    const workspace = await createOrganizerShellFixture(request, runId);
    const locationName = `E2E Operacyjna ${runId}`;
    const roomName = `Sala operacyjna ${runId}`;
    const instructorName = `Prowadzący operacyjny ${runId}`;
    const invitedEmail = `reception-${runId}@e2e.nebula.homes`;

    await loginViaUi(page, workspace.organizer);
    await gotoAsLoggedIn(page, workspace.organizer, "/dashboard");
    await expect(page.getByText("Brak lokalizacji").first()).toBeVisible();
    await expect(page.getByText("Brak instruktorów").first()).toBeVisible();

    await gotoAsLoggedIn(page, workspace.organizer, "/infrastructure");
    await page.getByRole("button", { name: "Dodaj lokalizację" }).first().click();
    const locationDialog = page.getByRole("dialog", { name: "Dodaj lokalizację" });
    await locationDialog.locator("#loc-name").fill(locationName);
    await locationDialog.locator("#loc-address").fill("ul. Operacyjna 10");
    await locationDialog.locator("#loc-city").fill("Warszawa");
    await locationDialog.getByRole("checkbox", { name: "Parking" }).click();
    await locationDialog.getByRole("checkbox", { name: "Wi-Fi" }).click();
    await locationDialog.getByRole("button", { name: "Dodaj" }).click();
    await expect(locationDialog).toBeHidden();
    const locationRow = page.getByRole("row").filter({ hasText: locationName }).first();
    await expect(locationRow).toBeVisible();
    await expect(locationRow.getByText("Parking")).toBeVisible();
    await expect(locationRow.getByText("Wi-Fi")).toBeVisible();
    await expect(page.getByText("1/1").first()).toBeVisible();

    await page.getByRole("button", { name: "Dodaj zasób" }).first().click();
    const roomDialog = page.getByRole("dialog", { name: "Dodaj zasób" });
    await roomDialog.locator("#res-name").fill(roomName);
    await roomDialog.getByText("Bez lokalizacji").click();
    await page.getByRole("option", { name: locationName }).click();
    await roomDialog.locator("#attr-capacity").fill("12");
    await roomDialog.locator("#attr-equipment").fill("projektor");
    await roomDialog.locator("#attr-equipment").press("Enter");
    await roomDialog.locator("#attr-equipment").fill("maty");
    await roomDialog.locator("#attr-equipment").press("Enter");
    await roomDialog.getByRole("button", { name: "Dodaj" }).click();
    await expect(roomDialog).toBeHidden();
    const roomRow = page.getByRole("row").filter({ hasText: roomName }).first();
    await expect(roomRow).toBeVisible();
    await expect(roomRow.getByText(locationName)).toBeVisible();
    await expect(roomRow.getByText(/12 os\.|projektor/)).toBeVisible();

    await page.getByRole("button", { name: "Dodaj zasób" }).first().click();
    const instructorDialog = page.getByRole("dialog", { name: "Dodaj zasób" });
    await instructorDialog.getByText("Miejsce / sala").click();
    await page.getByRole("option", { name: "Prowadzący" }).click();
    await instructorDialog.locator("#res-name").fill(instructorName);
    await instructorDialog.locator("#attr-specialty").fill("Robotyka");
    await instructorDialog.getByRole("button", { name: "Dodaj" }).click();
    await expect(instructorDialog).toBeHidden();
    await expect(
      page.getByRole("row").filter({ hasText: instructorName }).first(),
    ).toBeVisible();
    await expect(page.getByText("Prowadzący").filter({ visible: true }).first()).toBeVisible();

    await gotoAsLoggedIn(page, workspace.organizer, "/dashboard");
    await expect(page.getByText("Brak lokalizacji")).toHaveCount(0);
    await expect(page.getByText("Brak instruktorów")).toHaveCount(0);

    await gotoAsLoggedIn(page, workspace.organizer, "/staff");
    await page.getByRole("button", { name: "Zaproś członka" }).click();
    const inviteDialog = page.getByRole("dialog", { name: "Zaproś członka" });
    await inviteDialog.locator("#invite-email").fill(invitedEmail);
    await inviteDialog.getByText("Instruktor").click();
    await page.getByRole("option", { name: "Recepcja" }).click();
    await inviteDialog.getByText("Wszystkie lokalizacje").click();
    await page.getByRole("option", { name: locationName }).click();
    await inviteDialog.getByRole("button", { name: "Wyślij zaproszenie" }).click();
    await expect(inviteDialog).toBeHidden();
    const invitationRow = page.getByRole("row").filter({ hasText: invitedEmail }).first();
    await expect(invitationRow).toBeVisible();
    await expect(invitationRow.getByText("Recepcja")).toBeVisible();
    await expect(invitationRow.getByText("Oczekujące")).toBeVisible();

    const invitationToken = await getE2EInvitationTokenByEmail(
      request,
      invitedEmail,
    );
    const invitedContext = await browser.newContext({ baseURL: frontendURL });
    const invitedPage = await invitedContext.newPage();
    await invitedPage.goto(`/accept-invitation?token=${invitationToken}`);
    await expect(
      invitedPage.getByRole("heading", { name: "Zaproszenie do organizacji" }),
    ).toBeVisible();
    await invitedPage
      .getByRole("main")
      .getByRole("link", { name: "Zarejestruj się" })
      .click();
    await expect(invitedPage).toHaveURL(/\/sign-up\/register/);
    await invitedPage.locator("#email").fill(invitedEmail);
    await invitedPage.locator("#password").fill("KidosE2e2026!StrongAccess");
    await invitedPage
      .locator("#confirm-password")
      .fill("KidosE2e2026!StrongAccess");
    await invitedPage.getByText("Zaznacz wszystkie zgody").click();
    await invitedPage.getByRole("button", { name: "Utwórz konto" }).click();
    await expect(
      invitedPage.getByRole("heading", { name: "Zaproszenie do organizacji" }),
    ).toBeVisible();
    await expect(invitedPage.getByText(workspace.orgName)).toBeVisible();
    await expect(invitedPage.getByText("Recepcja").first()).toBeVisible();
    await invitedPage.getByRole("button", { name: "Przyjmij zaproszenie" }).click();
    await expect(
      invitedPage.getByRole("heading", { name: "Dołączyłeś do organizacji!" }),
    ).toBeVisible();
    await invitedPage.getByRole("button", { name: "Przejdź do dashboardu" }).click();
    await expect(
      invitedPage.getByRole("heading", { name: "Panel operacyjny" }),
    ).toBeVisible();
    await expect(invitedPage.getByText("Recepcja").first()).toBeVisible();
    await invitedContext.close();

    await page.reload();
    const memberRow = page.getByRole("row").filter({ hasText: invitedEmail }).first();
    await expect(memberRow).toBeVisible();
    await expect(memberRow.getByText("Aktywny")).toBeVisible();
  });

  test("anulowanie aktywnego zapisu aktualizuje konto rodzica i agregaty klienta", async ({
    browser,
    page,
    request,
  }) => {
    const fixture = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 2,
      parentLabel: "cancel-enrollment-family",
    });
    await completeMonthlyBookingByApi(request, fixture);

    await expectCustomerAggregate(request, fixture, {
      active_enrollment_count: 1,
      confirmed_booking_count: 0,
      total_paid: "100.00",
    });

    await loginViaUi(page, fixture.parent);
    await gotoAsLoggedIn(page, fixture.parent, "/my-account/bookings");
    await expect(page.getByText("Aktywny zapis").first()).toBeVisible();
    await page.getByRole("button", { name: "Anuluj zapis" }).click();
    await expect(page.getByText("Anulowana").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Anuluj zapis" })).toHaveCount(0);

    await expectCustomerAggregate(request, fixture, {
      active_enrollment_count: 0,
      confirmed_booking_count: 0,
      total_paid: "100.00",
    });

    const orgContext = await browser.newContext({ baseURL: frontendURL });
    const organizerPage = await orgContext.newPage();
    await loginViaUi(organizerPage, fixture.organizer);
    await gotoAsLoggedIn(organizerPage, fixture.organizer, "/customers");
    await expect(
      organizerPage.getByText(fixture.parent.email).filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      organizerPage.getByText(/100,00\s*zł/).filter({ visible: true }).first(),
    ).toBeVisible();
    await orgContext.close();
  });
});
