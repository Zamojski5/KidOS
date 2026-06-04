import { expect, test } from "@playwright/test";

import {
  ApiClient,
  apiURL,
  completeMonthlyBookingByApi,
  createParentForExistingOffer,
  createRecurringOfferFixture,
  createServiceAdmin,
  uniqueRunId,
} from "../helpers/api";
import { loginAdminViaUi } from "../helpers/ui";

test.describe("KidOS E2E: panel administratora serwisu", () => {
  test("service admin widzi BOK, finanse i publikuje marketplace-only ofertę bez rezerwacji online", async ({
    page,
    request,
  }) => {
    const runId = uniqueRunId();
    const admin = await createServiceAdmin(request, runId);
    const fixture = await createRecurringOfferFixture(request, {
      runId,
      capacity: 1,
      parentLabel: "admin-first",
    });
    await completeMonthlyBookingByApi(request, fixture);

    const waitlistFamily = await createParentForExistingOffer(
      request,
      "admin-waitlist",
      { childFirstName: "Mila" },
    );
    const waitlistApi = new ApiClient(request, waitlistFamily.user.token);
    await waitlistApi.post<Record<string, unknown>>("/waitlist", {
      variant_id: fixture.variantId,
      child_ids: [String(waitlistFamily.child.id)],
    });

    await loginAdminViaUi(page, admin, "/admin");
    await expect(
      page.getByRole("heading", { name: "Panel serwisu" }),
    ).toBeVisible();
    await expect(page.getByText("Rodzice B2C")).toBeVisible();
    await expect(page.getByText("Finanse")).toBeVisible();

    await page
      .getByPlaceholder("Szukaj uzytkownika, organizacji lub oferty")
      .fill(fixture.offerTitle);
    await page.getByRole("button", { name: "Szukaj" }).click();
    await expect(page.getByText(fixture.offerTitle).first()).toBeVisible();

    await page.goto("/admin/support");
    await expect(
      page.getByRole("heading", { name: "Centrum obslugi" }),
    ).toBeVisible();
    await expect(
      page.getByText(waitlistFamily.user.email).first(),
    ).toBeVisible();
    await expect(page.getByText(fixture.offerTitle).first()).toBeVisible();

    await page.goto("/admin/finance");
    await expect(
      page.getByRole("heading", { name: "Finanse platformy" }),
    ).toBeVisible();
    await expect(page.getByText(fixture.offerTitle).first()).toBeVisible();
    await expect(page.getByText(/succeeded|active/).first()).toBeVisible();

    const marketplaceTitle = `E2E Katalog Admin ${runId}`;
    await page.goto("/admin/offers?source=marketplace");
    await page.getByRole("button", { name: "Dodaj katalogowa" }).click();
    const dialog = page.getByRole("dialog", {
      name: "Nowa oferta katalogowa",
    });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Tytul").fill(marketplaceTitle);
    await dialog
      .getByLabel("Opis")
      .fill("Oferta katalogowa dodana przez panel administratora E2E.");
    await dialog.getByLabel("Wiek od").fill("6");
    await dialog.getByLabel("Wiek do").fill("12");
    await dialog.getByLabel("Tagi").fill("robotyka, katalog");
    await dialog.getByLabel("Zrodlo").fill("e2e_scraper");
    await dialog.getByLabel("ID zrodla").fill(`admin-${runId}`);
    await dialog.getByLabel("Nazwa organizatora").fill("E2E Katalog Studio");
    await dialog.getByLabel("Cena tekstowa").fill("Cena u organizatora");
    await dialog.getByLabel("Miasto").fill("Warszawa");
    await dialog.getByLabel("Adres").fill("ul. Katalogowa 8");
    await dialog.getByLabel("Lat").fill("52.2297");
    await dialog.getByLabel("Lng").fill("21.0122");
    await dialog.getByLabel("Email").fill(`kontakt-${runId}@example.test`);
    await dialog.getByRole("button", { name: "Zapisz" }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("row").filter({ hasText: marketplaceTitle }),
    ).toBeVisible();

    await page.goto(
      `/all-activities?q=${encodeURIComponent(marketplaceTitle)}&ageMin=8&ageMax=8`,
    );
    await expect(
      page.getByRole("link", {
        name: `Zobacz ofertę: ${marketplaceTitle}`,
      }),
    ).toBeVisible({
      timeout: 15_000,
    });

    const publicResponse = await request.get(
      `${apiURL}/offers?${new URLSearchParams({
        q: marketplaceTitle,
        age: "8",
        has_available_sessions: "true",
      })}`,
    );
    expect(publicResponse.status()).toBe(200);
    const publicOffers = (await publicResponse.json()) as {
      items: Array<{
        id: string;
        title: string;
        source: string;
        is_bookable: boolean;
      }>;
    };
    const catalogOffer = publicOffers.items.find(
      (item) => item.title === marketplaceTitle,
    );
    expect(catalogOffer).toBeTruthy();
    expect(catalogOffer?.source).toBe("marketplace");
    expect(catalogOffer?.is_bookable).toBe(false);

    await page.goto(`/offers/${catalogOffer?.id}`);
    await expect(
      page.getByRole("heading", {
        name: "Rezerwacja online nie jest dostępna",
      }),
    ).toBeVisible();
    await expect(
      page.getByText("Płatność online obsługuje Stripe."),
    ).toHaveCount(0);
  });
});
