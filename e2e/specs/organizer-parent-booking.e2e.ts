import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  ApiClient,
  completeMonthlyBookingByApi,
  createOrgBillingCheckoutByApi,
  createOrganizerShellFixture,
  createParentChildrenFixture,
  createRecurringOfferFixture,
  expireE2ECheckoutByApi,
  expectCustomerAggregate,
  registerUser,
  uniqueRunId,
  waitForChildVisible,
} from "../helpers/api";
import {
  bookFirstEligibleChildWithMonthlyCheckout,
  cancelE2ECheckout,
  completeE2ECheckout,
  gotoAsLoggedIn,
  loginViaUi,
  startBookingWithPaymentOption,
} from "../helpers/ui";

test.describe("KidOS E2E: oferta, rezerwacja, płatność i widoki organizatora", () => {
  test("rodzic opłaca zapis grupowy, a organizator widzi klienta, wpłatę, kalendarz i finanse", async ({
    browser,
    page,
    request,
  }) => {
    const fixture = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 2,
    });

    await loginViaUi(page, fixture.parent);
    await gotoAsLoggedIn(page, fixture.parent, "/all-activities");
    await page.getByPlaceholder("Czego szukasz?").fill(fixture.offerTitle);
    await page.getByRole("button", { name: /Szukaj/ }).click();
    const marketplaceOfferLink = page
      .getByRole("link", { name: `Zobacz ofertę: ${fixture.offerTitle}` })
      .first();
    await expect(marketplaceOfferLink).toBeVisible();
    await expect(marketplaceOfferLink).toHaveAttribute(
      "href",
      `/offers/${fixture.offerId}`,
    );
    await marketplaceOfferLink.scrollIntoViewIfNeeded();
    await Promise.all([
      page.waitForURL(new RegExp(`/offers/${fixture.offerId}`)),
      marketplaceOfferLink.click({ force: true }),
    ]);
    await expect(page).toHaveURL(new RegExp(`/offers/${fixture.offerId}`));
    await bookFirstEligibleChildWithMonthlyCheckout(
      page,
      fixture.parent,
      fixture.offerId,
    );
    await completeE2ECheckout(page, fixture.parent);

    await expectCustomerAggregate(request, fixture, {
      active_enrollment_count: 1,
      confirmed_booking_count: 0,
      total_paid: "100.00",
    });

    const organizerContext = await browser.newContext();
    const organizerPage = await organizerContext.newPage();
    await loginViaUi(organizerPage, fixture.organizer);

    await gotoAsLoggedIn(organizerPage, fixture.organizer, "/dashboard");
    await expect(
      organizerPage.getByText(fixture.offerTitle).filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      organizerPage.getByText(/100,00\s*zł/).filter({ visible: true }).first(),
    ).toBeVisible();

    await gotoAsLoggedIn(organizerPage, fixture.organizer, "/offers");
    const publishedOfferRow = organizerPage
      .getByRole("row")
      .filter({ hasText: fixture.offerTitle })
      .first();
    await expect(publishedOfferRow).toBeVisible();
    await expect(publishedOfferRow.getByText("Opublikowana")).toBeVisible();
    await expect(publishedOfferRow.getByText("Szkic")).toHaveCount(0);

    await gotoAsLoggedIn(organizerPage, fixture.organizer, "/customers");
    await expect(
      organizerPage.getByText(fixture.parent.email).filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      organizerPage.getByText("Zosia").filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      organizerPage.getByText(fixture.offerTitle).filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      organizerPage.getByText(/100,00\s*zł/).filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      organizerPage.getByText("Zapisy grupowe").filter({ visible: true }).first(),
    ).toBeVisible();

    await gotoAsLoggedIn(organizerPage, fixture.organizer, "/calendar");
    await expect(organizerPage.getByText(fixture.offerTitle).first()).toBeVisible();
    await expect(
      organizerPage.getByText("1 aktywnych zapisów").first(),
    ).toBeVisible();

    await gotoAsLoggedIn(organizerPage, fixture.organizer, "/finances");
    await expect(
      organizerPage.getByText(/100,00\s*zł/).filter({ visible: true }).first(),
    ).toBeVisible();

    await gotoAsLoggedIn(organizerPage, fixture.organizer, "/analytics");
    const analyticsRow = organizerPage
      .getByRole("row")
      .filter({ hasText: fixture.offerTitle })
      .first();
    await expect(analyticsRow).toBeVisible();
    await expect(analyticsRow.getByText(/1\s+klik/i)).toBeVisible();
    await expect(analyticsRow.getByText(/1\s+opł/i)).toBeVisible();
    await expect(analyticsRow.getByText(/1\s+zapis/i)).toBeVisible();
    await expect(analyticsRow.getByText(/2\s+termin/i)).toBeVisible();

    await organizerContext.close();
  });

  test("organizator tworzy ofertę przez UI, buduje infrastrukturę, publikuje i rodzic rezerwuje", async ({
    browser,
    page,
    request,
  }) => {
    const runId = uniqueRunId();
    const workspace = await createOrganizerShellFixture(request, runId);
    const parentFixture = await createParentChildrenFixture(request, runId, {
      parentLabel: "ui-parent",
    });
    const title = `E2E Builder Robotyka ${runId}`;
    const locationName = `E2E Modal Lokalizacja ${runId}`;
    const roomName = `Sala z modala ${runId}`;
    const instructorName = `Prowadzący z modala ${runId}`;

    await loginViaUi(page, workspace.organizer);
    await gotoAsLoggedIn(page, workspace.organizer, "/offers/new");
    await page.getByRole("button", { name: /Edukacja/ }).click();
    await page
      .getByPlaceholder("np. Angielski dla dzieci 7-9 lat")
      .fill(title);
    await page
      .getByPlaceholder("Krótko opisz, dla kogo jest oferta i co dziecko zyska.")
      .fill("Oferta utworzona przez UI, konfigurowana w builderze E2E.");
    await page.getByRole("button", { name: /Zapisz i skonfiguruj plan/ }).click();

    await expect(page).toHaveURL(/\/offers\/[^/]+\/builder/);
    const offerId = new URL(page.url()).pathname.split("/")[2];
    expect(offerId, "offer id from builder URL").toBeTruthy();
    await expect(page.getByRole("heading", { name: "Plan oferty" })).toBeVisible();
    await expect(page.getByText(title).first()).toBeVisible();

    await page.getByText("Użyj wzoru").click();
    await page.getByRole("button", { name: "Zastosuj wzór" }).click();
    await page
      .getByRole("navigation", { name: "Kroki planu oferty" })
      .getByRole("button", { name: /Grupa/ })
      .click();
    await page.locator("#builder-variant-name").fill("Grupa UI 7-9 lat");
    await page.locator("#builder-variant-age-min").fill("7");
    await page.locator("#builder-variant-age-max").fill("9");

    await page.getByRole("button", { name: /Kto i gdzie/ }).click();
    const resourceSection = page.locator("#builder-resources");
    await resourceSection
      .getByRole("button", { name: "Lokalizacja", exact: true })
      .click();
    const locationDialog = page.getByRole("dialog", {
      name: "Dodaj lokalizację",
    });
    await locationDialog.locator("#loc-name").fill(locationName);
    await locationDialog.locator("#loc-address").fill("ul. Modalna 4");
    await locationDialog.locator("#loc-city").fill("Warszawa");
    await locationDialog.getByRole("checkbox", { name: "Parking" }).click();
    await locationDialog.getByRole("checkbox", { name: "Wi-Fi" }).click();
    await locationDialog.getByRole("button", { name: "Dodaj" }).click();
    await expect(locationDialog).toBeHidden();
    await expect(page.locator("#builder-location")).toHaveValue(/.+/);

    await resourceSection
      .getByRole("button", { name: "Sala", exact: true })
      .click();
    const roomDialog = page.getByRole("dialog", { name: "Dodaj zasób" });
    await roomDialog.locator("#res-name").fill(roomName);
    await roomDialog.getByRole("combobox").nth(1).click();
    await page.getByRole("option", { name: locationName }).click();
    await roomDialog.locator("#attr-capacity").fill("6");
    await roomDialog.locator("#attr-equipment").fill("maty");
    await roomDialog.locator("#attr-equipment").press("Enter");
    await roomDialog.locator("#attr-equipment").fill("projektor");
    await roomDialog.locator("#attr-equipment").press("Enter");
    await roomDialog.getByRole("button", { name: "Dodaj" }).click();
    await expect(roomDialog).toBeHidden();
    await expect(page.locator("#builder-resource-sala")).toHaveValue(/.+/);

    await resourceSection
      .getByRole("button", { name: "Prowadzący", exact: true })
      .click();
    const instructorDialog = page.getByRole("dialog", { name: "Dodaj zasób" });
    await instructorDialog.locator("#res-name").fill(instructorName);
    await instructorDialog.locator("#attr-specialty").fill("Robotyka");
    await instructorDialog.getByRole("button", { name: "Dodaj" }).click();
    await expect(instructorDialog).toBeHidden();
    await expect(page.locator("#builder-resource-instructor")).toHaveValue(/.+/);

    const selectedRoomId = await page.locator("#builder-resource-sala").inputValue();
    await page.locator("#builder-resource-sala").selectOption("");
    await page.getByRole("button", { name: /Zapisz grupę/ }).first().click();
    await expect(
      page.getByText(/Przypisz jedną salę do zajęć stacjonarnych/).first(),
    ).toBeVisible();
    await page.locator("#builder-resource-sala").selectOption(selectedRoomId);
    await page
      .locator("#builder-resource-instructor")
      .selectOption({ label: instructorName });

    await page
      .getByRole("navigation", { name: "Kroki planu oferty" })
      .getByRole("button", { name: /Cena/ })
      .click();
    await page.locator("#builder-price-amount").fill("500");
    await page.locator("#builder-capacity-max").fill("6");
    await page.getByRole("button", { name: /Zapisz grupę/ }).last().click();

    await expect(page.getByText(/Grupa zapisana/).first()).toBeVisible();
    await expect(page.getByText("Grupa UI 7-9 lat").first()).toBeVisible();
    await expect(page.getByText(locationName).first()).toBeVisible();

    await gotoAsLoggedIn(page, workspace.organizer, "/offers");
    const offerRow = page.getByRole("row").filter({ hasText: title }).first();
    await expect(offerRow).toBeVisible();
    await offerRow.getByRole("button", { name: "Akcje oferty" }).click();
    await page.getByRole("menuitem", { name: "Publikuj" }).click();
    await expect(offerRow.getByText("Opublikowana")).toBeVisible();

    const parentContext = await browser.newContext();
    const parentPage = await parentContext.newPage();
    await loginViaUi(parentPage, parentFixture.parent);
    await bookFirstEligibleChildWithMonthlyCheckout(
      parentPage,
      parentFixture.parent,
      offerId,
    );
    await completeE2ECheckout(parentPage, parentFixture.parent);
    await parentContext.close();

    await gotoAsLoggedIn(page, workspace.organizer, "/customers");
    await expect(
      page.getByText(parentFixture.parent.email).filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible();
    await expect(
      page.getByText(/100,00\s*zł/).filter({ visible: true }).first(),
    ).toBeVisible();
  });

  test("billing publikacji i promowania odświeża /offers bez duplikowania akcji", async ({
    page,
    request,
  }) => {
    const fixture = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 2,
      publish: false,
    });

    await loginViaUi(page, fixture.organizer);
    await gotoAsLoggedIn(page, fixture.organizer, "/offers");
    const offerRow = page
      .getByRole("row")
      .filter({ hasText: fixture.offerTitle })
      .first();
    await expect(offerRow).toBeVisible();
    await expect(offerRow.getByText("Szkic")).toBeVisible();

    const publishCheckout = await createOrgBillingCheckoutByApi(
      request,
      fixture.organizer,
      {
        productCode: "offer_publish",
        offerId: fixture.offerId,
        successPath: `/offers?billing_session_id={CHECKOUT_SESSION_ID}&publish_offer_id=${fixture.offerId}`,
      },
    );
    await page.goto(publishCheckout.checkout_url);
    await page.getByRole("button", { name: "Opłać testowo" }).click();
    await expect(page).toHaveURL(/\/offers/);
    await expect(offerRow.getByText("Opublikowana")).toBeVisible();
    await expect(offerRow.getByText("Szkic")).toHaveCount(0);
    await expect(offerRow.getByText("Standard")).toBeVisible();

    const promoteCheckout = await createOrgBillingCheckoutByApi(
      request,
      fixture.organizer,
      {
        productCode: "offer_promoted_7d",
        offerId: fixture.offerId,
        successPath: "/offers?billing_session_id={CHECKOUT_SESSION_ID}",
      },
    );
    await page.goto(promoteCheckout.checkout_url);
    await page.getByRole("button", { name: "Opłać testowo" }).click();
    await expect(page).toHaveURL(/\/offers/);
    await expect(offerRow.getByText("Promowana").first()).toBeVisible();
    await offerRow.getByRole("button", { name: "Akcje oferty" }).click();
    await expect(
      page.getByRole("menuitem", { name: "Promuj ofertę" }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");

    await page.goto("/all-activities");
    await page.getByPlaceholder("Czego szukasz?").fill(fixture.offerTitle);
    await page.getByRole("button", { name: /Szukaj/ }).click();
    const marketplaceOffer = page
      .getByRole("link", { name: `Zobacz ofertę: ${fixture.offerTitle}` })
      .first();
    await expect(marketplaceOffer).toBeVisible();
    await expect(
      marketplaceOffer.getByText("Promowane").filter({ visible: true }).first(),
    ).toBeVisible();
  });

  test("rodzic wybiera płatność za cały semestr zamiast miesięcznej", async ({
    page,
    request,
  }) => {
    const fixture = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 2,
      parentLabel: "semester-family",
    });

    await loginViaUi(page, fixture.parent);
    await startBookingWithPaymentOption(page, fixture.parent, fixture.offerId, /Cały semestr/, [
      "Zosia",
    ]);
    await expect(
      page.getByText(/Płatność przyjęta|Aktywny zapis/).first(),
    ).toBeVisible();

    await expectCustomerAggregate(request, fixture, {
      active_enrollment_count: 1,
      confirmed_booking_count: 0,
      total_paid: "500.00",
    });
  });

  test("rodzic wybiera raty, a panel rezerwacji pokazuje kolejną ratę", async ({
    page,
    request,
  }) => {
    const fixture = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 2,
      parentLabel: "installment-family",
    });

    await loginViaUi(page, fixture.parent);
    await startBookingWithPaymentOption(page, fixture.parent, fixture.offerId, /3 raty/, [
      "Zosia",
    ]);
    await completeE2ECheckout(page, fixture.parent);
    await expect(page.getByText(/Opłać ratę/).first()).toBeVisible();
    await expect(page.getByText(/166,67\s*zł/).first()).toBeVisible();
    await page.getByRole("button", { name: /Opłać ratę/ }).click();
    await completeE2ECheckout(page, fixture.parent);
    await expect(page.getByText(/166,66\s*zł/).first()).toBeVisible();

    await expectCustomerAggregate(request, fixture, {
      active_enrollment_count: 1,
      confirmed_booking_count: 0,
      total_paid: "333.34",
    });
  });

  test("rodzic może dopisać drugie dziecko po pierwszym zapisie", async ({
    page,
    request,
  }) => {
    const fixture = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 2,
      parentLabel: "siblings-family",
      withSecondEligibleChild: true,
    });

    await loginViaUi(page, fixture.parent);
    await bookFirstEligibleChildWithMonthlyCheckout(
      page,
      fixture.parent,
      fixture.offerId,
      "Zosia",
    );
    await completeE2ECheckout(page, fixture.parent);

    await gotoAsLoggedIn(page, fixture.parent, `/offers/${fixture.offerId}`);
    await page.getByRole("button", { name: /Miesięcznie/ }).click();
    await expect(page.getByText(/Już zapisane:.*Zosia/s).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Tomek/ })).toBeEnabled();
    await page.getByRole("button", { name: /Tomek/ }).click();
    await expect(
      page.getByRole("button", { name: /Przejdź do płatności/ }),
    ).toBeEnabled();
    await page.getByRole("button", { name: /Przejdź do płatności/ }).click();
    await completeE2ECheckout(page, fixture.parent);

    await expectCustomerAggregate(request, fixture, {
      active_enrollment_count: 2,
      confirmed_booking_count: 0,
      total_paid: "200.00",
    });
  });

  test("edycja oferty, grupy i sali po zapisach zachowuje rezerwacje i widoki", async ({
    page,
    request,
  }) => {
    const fixture = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 2,
      parentLabel: "post-edit-family",
    });
    await completeMonthlyBookingByApi(request, fixture);

    const orgApi = new ApiClient(request, fixture.organizer.token);
    const newRoom = await orgApi.post<Record<string, unknown>>(
      "/organizations/resources",
      {
        name: `Sala po zapisie ${fixture.offerId.slice(0, 8)}`,
        type: "sala",
        location_id: fixture.locationId,
        attributes_json: {
          capacity: 2,
          equipment: ["tablica", "kamera"],
        },
      },
    );
    const updatedTitle = `${fixture.offerTitle} aktualizacja`;
    const updatedGroup = `Grupa po zapisie ${fixture.offerId.slice(0, 8)}`;

    await loginViaUi(page, fixture.organizer);
    await gotoAsLoggedIn(
      page,
      fixture.organizer,
      `/offers/${fixture.offerId}/builder?variant_id=${fixture.variantId}`,
    );
    await expect(page.locator("#builder-variant-name")).toHaveValue(/Grupa/);
    await page.getByText("Edytuj dane oferty").click();
    await page.locator("#offer-base-title").fill(updatedTitle);
    await page.getByRole("button", { name: "Zapisz dane oferty" }).click();
    await expect(
      page.getByText(updatedTitle).filter({ visible: true }).first(),
    ).toBeVisible();

    await page.locator("#builder-variant-name").fill(updatedGroup);
    await page.getByRole("button", { name: /Kto i gdzie/ }).click();
    await page.locator("#builder-resource-sala").selectOption(String(newRoom.id));
    await page.getByRole("button", { name: /Zapisz grupę/ }).first().click();
    await expect(page.getByText(/Grupa zapisana/).first()).toBeVisible();

    await expectCustomerAggregate(request, fixture, {
      active_enrollment_count: 1,
      confirmed_booking_count: 0,
      total_paid: "100.00",
    });

    await gotoAsLoggedIn(page, fixture.organizer, "/calendar");
    await expect(
      page.getByText(updatedTitle).filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByText(updatedGroup).filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByText(String(newRoom.name)).filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(page.getByText("1 aktywnych zapisów").first()).toBeVisible();

    await gotoAsLoggedIn(page, fixture.organizer, "/customers");
    await expect(
      page.getByText(fixture.parent.email).filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByText(updatedTitle).filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByText(/100,00\s*zł/).filter({ visible: true }).first(),
    ).toBeVisible();

    await gotoAsLoggedIn(page, fixture.organizer, "/analytics");
    const analyticsRow = page
      .getByRole("row")
      .filter({ hasText: updatedTitle })
      .first();
    await expect(analyticsRow).toBeVisible();
    await expect(analyticsRow.getByText(/1\s+opł/i)).toBeVisible();
    await expect(analyticsRow.getByText(/1\s+zapis/i)).toBeVisible();
  });

  test("anulowanie checkouta zwalnia miejsce i nie tworzy zapisu ani wpłaty", async ({
    browser,
    page,
    request,
  }) => {
    const fixture = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 1,
    });

    await loginViaUi(page, fixture.parent);
    await bookFirstEligibleChildWithMonthlyCheckout(
      page,
      fixture.parent,
      fixture.offerId,
    );
    await cancelE2ECheckout(page, fixture.parent);
    await gotoAsLoggedIn(page, fixture.parent, `/offers/${fixture.offerId}`);

    await expect(page.getByText(/1\/1 miejsc wolnych/).first()).toBeVisible();
    await page.getByRole("button", { name: /Miesięcznie/ }).click();
    await page.getByRole("button", { name: /Zosia/ }).click();
    await expect(
      page.getByRole("button", { name: /Przejdź do płatności/ }),
    ).toBeEnabled();

    const organizerContext = await browser.newContext();
    const organizerPage = await organizerContext.newPage();
    await loginViaUi(organizerPage, fixture.organizer);
    await gotoAsLoggedIn(organizerPage, fixture.organizer, "/customers");
    await expect(organizerPage.getByText(fixture.parent.email)).toHaveCount(0);
    await expect(organizerPage.getByText(/100,00\s*zł/)).toHaveCount(0);
    await organizerContext.close();
  });

  test("porzucony checkout wygaszony przez webhook zwalnia miejsce", async ({
    browser,
    page,
    request,
  }) => {
    const fixture = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 1,
      parentLabel: "abandoned-family",
    });

    await loginViaUi(page, fixture.parent);
    await bookFirstEligibleChildWithMonthlyCheckout(
      page,
      fixture.parent,
      fixture.offerId,
    );
    const abandonedSessionId = new URL(page.url()).searchParams.get("session_id");
    expect(abandonedSessionId, "E2E checkout session id").toBeTruthy();
    await page.goto("/all-activities");
    await expireE2ECheckoutByApi(request, abandonedSessionId ?? "");
    await gotoAsLoggedIn(page, fixture.parent, `/offers/${fixture.offerId}`);

    await expect(page.getByText(/1\/1 miejsc wolnych/).first()).toBeVisible();
    await page.getByRole("button", { name: /Miesięcznie/ }).click();
    await page.getByRole("button", { name: /Zosia/ }).click();
    await expect(
      page.getByRole("button", { name: /Przejdź do płatności/ }),
    ).toBeEnabled();

    const organizerContext = await browser.newContext();
    const organizerPage = await organizerContext.newPage();
    await loginViaUi(organizerPage, fixture.organizer);
    await gotoAsLoggedIn(organizerPage, fixture.organizer, "/customers");
    await expect(organizerPage.getByText(fixture.parent.email)).toHaveCount(0);
    await expect(organizerPage.getByText(/100,00\s*zł/)).toHaveCount(0);
    await organizerContext.close();
  });

  test("aktywny nieopłacony hold nie pozwala temu samemu dziecku wejść na waitlistę", async ({
    page,
    request,
  }) => {
    const fixture = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 1,
      parentLabel: "active-hold-family",
    });

    await loginViaUi(page, fixture.parent);
    await bookFirstEligibleChildWithMonthlyCheckout(
      page,
      fixture.parent,
      fixture.offerId,
    );
    const activeHoldSessionId = new URL(page.url()).searchParams.get("session_id");
    expect(activeHoldSessionId, "E2E checkout session id").toBeTruthy();

    await gotoAsLoggedIn(page, fixture.parent, `/offers/${fixture.offerId}`);
    await expect(
      page.getByText("Brak miejsc · dostępna lista oczekujących").first(),
    ).toBeVisible();
    await page.getByRole("button", { name: /Zosia/ }).click();
    await page
      .getByRole("button", { name: "Zapisz na listę oczekujących" })
      .click();
    await expect(
      page.getByText(/rozpoczętą rezerwację|Dokończ płatność/i).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Jesteś na liście oczekujących" }),
    ).toHaveCount(0);

    await expireE2ECheckoutByApi(request, activeHoldSessionId ?? "");
  });

  test("dziecko poza zakresem wieku blokuje UI i backend seat hold", async ({
    page,
    request,
  }) => {
    const fixture = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 2,
      parentLabel: "age-parent",
      childBirthDate: "2012-01-01",
    });

    await loginViaUi(page, fixture.parent);
    await gotoAsLoggedIn(page, fixture.parent, `/offers/${fixture.offerId}`);
    await page.getByRole("button", { name: /Miesięcznie/ }).click();

    await expect(
      page.getByText("Nie masz dziecka pasującego do wieku tego planu."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Przejdź do płatności/ }),
    ).toBeDisabled();

    const parentApi = new ApiClient(request, fixture.parent.token);
    await parentApi.postExpectStatus(
      "/seat-holds",
      {
        variant_id: fixture.variantId,
        payment_option_id: fixture.monthlyOptionId,
        child_ids: [fixture.children.eligible],
      },
      409,
    );
  });

  test("brak miejsc przełącza rodzica na listę oczekujących i pokazuje ją organizatorowi", async ({
    browser,
    page,
    request,
  }) => {
    const firstFamily = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 1,
      parentLabel: "first-family",
    });
    await completeMonthlyBookingByApi(request, firstFamily);

    const secondParent = await createSecondParentForExistingOffer(
      request,
      firstFamily.offerId,
      "waitlist-family",
    );

    await loginViaUi(page, secondParent.user);
    await gotoAsLoggedIn(page, secondParent.user, `/offers/${firstFamily.offerId}`);
    await expect(
      page.getByText("Brak miejsc · dostępna lista oczekujących").first(),
    ).toBeVisible();
    await page.getByRole("button", { name: /Mila/ }).click();
    await page
      .getByRole("button", { name: "Zapisz na listę oczekujących" })
      .click();
    await expect(page.getByText(/liście oczekujących/).first()).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Jesteś na liście oczekujących" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Zapisz na listę oczekujących" }),
    ).toHaveCount(0);

    const organizerContext = await browser.newContext();
    const organizerPage = await organizerContext.newPage();
    await loginViaUi(organizerPage, firstFamily.organizer);
    await gotoAsLoggedIn(organizerPage, firstFamily.organizer, "/customers");
    await expect(organizerPage.getByText(secondParent.user.email)).toBeVisible();
    await expect(organizerPage.getByText("Lista oczekujących")).toBeVisible();
    await expect(
      organizerPage.getByText(firstFamily.offerTitle).first(),
    ).toBeVisible();
    await gotoAsLoggedIn(organizerPage, firstFamily.organizer, "/calendar");
    await expect(
      organizerPage.getByText(firstFamily.offerTitle).first(),
    ).toBeVisible();
    await expect(
      organizerPage.getByText("1 aktywnych zapisów").first(),
    ).toBeVisible();
    await expect(organizerPage.getByText("1 oczekuje").first()).toBeVisible();
    await expect(organizerPage.getByText("1/1").first()).toBeVisible();
    const calendarSessionButton = organizerPage
      .getByRole("button")
      .filter({ hasText: firstFamily.offerTitle })
      .filter({ visible: true })
      .first();
    await expect(calendarSessionButton).toBeVisible();
    await calendarSessionButton.click();
    const sessionDialog = organizerPage
      .getByRole("dialog")
      .filter({ hasText: firstFamily.offerTitle });
    const waitlistPanel = sessionDialog.locator(
      '[aria-label="Lista oczekujących dla sesji"]',
    );
    await expect(waitlistPanel).toBeVisible();
    await expect(waitlistPanel.getByText("Mila")).toBeVisible();

    await gotoAsLoggedIn(organizerPage, firstFamily.organizer, "/analytics");
    const waitlistAnalyticsRow = organizerPage
      .getByRole("row")
      .filter({ hasText: firstFamily.offerTitle })
      .first();
    await expect(waitlistAnalyticsRow).toBeVisible();
    await expect(waitlistAnalyticsRow.getByText(/1\s+zapis/i)).toBeVisible();
    await organizerContext.close();
  });

  test("archiwizacja oferty usuwa ją z marketplace, ale zostawia historię w panelu organizatora", async ({
    browser,
    page,
    request,
  }) => {
    const fixture = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 2,
    });

    await page.goto("/all-activities");
    await page.getByPlaceholder("Czego szukasz?").fill(fixture.offerTitle);
    const marketplaceOfferLink = page
      .getByRole("link", { name: `Zobacz ofertę: ${fixture.offerTitle}` })
      .first();
    await expect(marketplaceOfferLink).toBeVisible();

    const organizerContext = await browser.newContext();
    const organizerPage = await organizerContext.newPage();
    await loginViaUi(organizerPage, fixture.organizer);
    await gotoAsLoggedIn(organizerPage, fixture.organizer, "/offers");
    const offerRow = organizerPage
      .getByRole("row")
      .filter({ hasText: fixture.offerTitle })
      .first();
    await expect(offerRow).toBeVisible();
    await offerRow.getByRole("button", { name: "Akcje oferty" }).click();
    await organizerPage.getByRole("menuitem", { name: "Archiwizuj" }).click();
    await expect(offerRow.getByText(/Archiwum|archiw/i).first()).toBeVisible();

    await page.goto("/all-activities");
    await page.getByPlaceholder("Czego szukasz?").fill(fixture.offerTitle);
    await expect(
      page.getByRole("link", { name: `Zobacz ofertę: ${fixture.offerTitle}` }),
    ).toHaveCount(0);

    await gotoAsLoggedIn(organizerPage, fixture.organizer, "/offers");
    await expect(organizerPage.getByText(fixture.offerTitle).first()).toBeVisible();
    await expect(organizerPage.getByText(/Archiwum|archiw/i).first()).toBeVisible();
    await organizerContext.close();
  });
});

async function createSecondParentForExistingOffer(
  request: APIRequestContext,
  offerId: string,
  label: string,
) {
  const runId = uniqueRunId();
  const user = await registerUser(request, "parent", runId, label);
  const parentApi = new ApiClient(request, user.token);
  const child = await parentApi.post<Record<string, unknown>>("/users/me/children", {
    first_name: "Mila",
    last_name: "Waitlist",
    date_of_birth: "2018-01-01",
    consent_data_processing: true,
    consent_last_name_visible: true,
    consent_health_data: true,
  });
  await waitForChildVisible(request, user.token, String(child.id));
  return { user, child, offerId };
}
