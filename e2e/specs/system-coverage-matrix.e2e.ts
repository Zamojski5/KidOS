import {
  expect,
  test,
  type APIRequestContext,
  type APIResponse,
  type Page,
} from "@playwright/test";

import {
  ApiClient,
  apiURL,
  completeCheckoutSessionByApi,
  completeMonthlyBookingByApi,
  createOrgMemberByInvitationApi,
  createOrganizerShellFixture,
  createParentCheckoutByApi,
  createParentForExistingOffer,
  createPaymentIntentByApi,
  createRecurringOfferFixture,
  createSeatHoldByApi,
  createVariantFormatFixture,
  expectCustomerAggregate,
  uniqueRunId,
  type TestUser,
  type TestVariantFixture,
  type TestVariantFormat,
} from "../helpers/api";
import { gotoAsLoggedIn, loginViaUi } from "../helpers/ui";

test.describe("KidOS E2E: macierz krytycznych regresji systemowych", () => {
  test("równoległe seat-holdy przy ostatnim miejscu pozwalają wygrać tylko jednej rodzinie", async ({
    request,
  }) => {
    const fixture = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 1,
      parentLabel: "race-winner",
    });
    const secondFamily = await createParentForExistingOffer(request, "race-loser", {
      childFirstName: "Mila",
    });

    const firstPayload = {
      variant_id: fixture.variantId,
      payment_option_id: fixture.monthlyOptionId,
      child_ids: [fixture.children.eligible],
      idempotency_key: `race-first-${uniqueRunId()}`,
    };
    const secondPayload = {
      variant_id: fixture.variantId,
      payment_option_id: fixture.monthlyOptionId,
      child_ids: [String(secondFamily.child.id)],
      idempotency_key: `race-second-${uniqueRunId()}`,
    };

    const [firstResponse, secondResponse] = await Promise.all([
      postSeatHoldRaw(request, fixture.parent, firstPayload),
      postSeatHoldRaw(request, secondFamily.user, secondPayload),
    ]);

    const statuses = [firstResponse.status(), secondResponse.status()].sort();
    expect(statuses).toEqual([201, 409]);

    const winner =
      firstResponse.status() === 201
        ? { response: firstResponse, user: fixture.parent }
        : { response: secondResponse, user: secondFamily.user };
    const hold = (await winner.response.json()) as { id: string };
    const winnerApi = new ApiClient(request, winner.user.token);
    await winnerApi.deleteExpectStatus(`/seat-holds/${hold.id}`, 204);

    const offers = await listPublicOffers(request, { q: fixture.offerTitle });
    const offer = offers.items.find((item) => item.id === fixture.offerId);
    expect(offer?.available_spots).toBe(1);
  });

  test("podwójne completed webhook nie dubluje zapisu ani wpłaty", async ({
    request,
  }) => {
    const fixture = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 2,
      parentLabel: "idempotent-payment",
    });

    const hold = await createSeatHoldByApi(request, fixture.parent, {
      variant_id: fixture.variantId,
      payment_option_id: fixture.monthlyOptionId,
      child_ids: [fixture.children.eligible],
      idempotency_key: `double-webhook-${uniqueRunId()}`,
    });
    const checkout = await createParentCheckoutByApi(
      request,
      fixture.parent,
      String(hold.id),
      fixture.offerId,
    );

    await completeCheckoutSessionByApi(
      request,
      String(checkout.checkout_session_id),
    );
    await completeCheckoutSessionByApi(
      request,
      String(checkout.checkout_session_id),
    );

    const parentApi = new ApiClient(request, fixture.parent.token);
    const enrollments = await parentApi.get<Array<Record<string, unknown>>>(
      "/me/enrollments",
    );
    expect(enrollments.filter((item) => item.status === "active")).toHaveLength(1);
    await expectCustomerAggregate(request, fixture, {
      active_enrollment_count: 1,
      confirmed_booking_count: 0,
      total_paid: "100.00",
    });
  });

  test("zwolnienie miejsca oferuje waitlistę kolejnej rodzinie, a płatność konwertuje wpis", async ({
    request,
  }) => {
    const fixture = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 1,
      parentLabel: "waitlist-first",
    });
    await completeMonthlyBookingByApi(request, fixture);

    const secondFamily = await createParentForExistingOffer(
      request,
      "waitlist-convert",
      { childFirstName: "Mila" },
    );
    const secondApi = new ApiClient(request, secondFamily.user.token);
    await secondApi.post<Record<string, unknown>>("/waitlist", {
      variant_id: fixture.variantId,
      child_ids: [String(secondFamily.child.id)],
    });

    const firstApi = new ApiClient(request, fixture.parent.token);
    const firstEnrollments = await firstApi.get<Array<Record<string, unknown>>>(
      "/me/enrollments",
    );
    const activeEnrollment = firstEnrollments.find(
      (item) => item.status === "active",
    );
    expect(activeEnrollment?.id).toBeTruthy();
    await firstApi.post<Record<string, unknown>>(
      `/me/enrollments/${String(activeEnrollment?.id)}/cancel`,
      {},
      200,
    );

    await expect
      .poll(async () => {
        const entries = await secondApi.get<Array<Record<string, unknown>>>(
          "/me/waitlist",
        );
        return entries[0]?.status;
      })
      .toBe("offered");

    const hold = await createSeatHoldByApi(request, secondFamily.user, {
      variant_id: fixture.variantId,
      payment_option_id: fixture.monthlyOptionId,
      child_ids: [String(secondFamily.child.id)],
      idempotency_key: `waitlist-converted-${uniqueRunId()}`,
    });
    const checkout = await createParentCheckoutByApi(
      request,
      secondFamily.user,
      String(hold.id),
      fixture.offerId,
    );
    await completeCheckoutSessionByApi(
      request,
      String(checkout.checkout_session_id),
    );

    await expect
      .poll(async () => {
        const entries = await secondApi.get<Array<Record<string, unknown>>>(
          "/me/waitlist",
        );
        return entries.length;
      })
      .toBe(0);

    const orgApi = new ApiClient(request, fixture.organizer.token);
    const waitlistRows = await orgApi.get<Array<Record<string, unknown>>>(
      `/org/waitlist?variant_id=${fixture.variantId}`,
    );
    expect(waitlistRows).toHaveLength(0);
    const customers = await orgApi.get<Array<Record<string, unknown>>>(
      "/org/customers",
    );
    const secondCustomer = customers.find(
      (row) => row.email === secondFamily.user.email,
    );
    expect(secondCustomer?.active_enrollment_count).toBe(1);
    expect(secondCustomer?.total_paid).toBe("100.00");
  });

  test("formaty ofert: jednorazowe, turnus, wizyty i all-attendees dają poprawne rezerwacje", async ({
    request,
  }) => {
    const matrix: Array<{
      format: TestVariantFormat;
      expectedBookingCount: number;
      expectedEnrollmentCount: number;
      configureHold: (
        fixture: TestVariantFixture,
      ) => Parameters<typeof createSeatHoldByApi>[2];
    }> = [
      {
        format: "one_time_event",
        expectedBookingCount: 1,
        expectedEnrollmentCount: 0,
        configureHold: (fixture) => ({
          variant_id: fixture.variantId,
          payment_option_id: fixture.upfrontOptionId,
          class_session_id: fixture.sessionIds[0],
          child_ids: [fixture.children.eligible],
          idempotency_key: `one-time-${uniqueRunId()}`,
        }),
      },
      {
        format: "multi_day_event",
        expectedBookingCount: 1,
        expectedEnrollmentCount: 0,
        configureHold: (fixture) => ({
          variant_id: fixture.variantId,
          payment_option_id: fixture.upfrontOptionId,
          session_group_id: fixture.sessionGroupId,
          child_ids: [fixture.children.eligible],
          idempotency_key: `multi-day-${uniqueRunId()}`,
        }),
      },
      {
        format: "appointment_slots",
        expectedBookingCount: 1,
        expectedEnrollmentCount: 0,
        configureHold: (fixture) => ({
          variant_id: fixture.variantId,
          payment_option_id: fixture.upfrontOptionId,
          class_session_id: fixture.sessionIds[0],
          child_ids: [fixture.children.eligible],
          idempotency_key: `appointment-${uniqueRunId()}`,
        }),
      },
      {
        format: "recurring_class",
        expectedBookingCount: 0,
        expectedEnrollmentCount: 1,
        configureHold: (fixture) => ({
          variant_id: fixture.variantId,
          payment_option_id: fixture.monthlyOptionId,
          child_ids: [fixture.children.eligible],
          idempotency_key: `recurring-${uniqueRunId()}`,
        }),
      },
    ];

    for (const item of matrix) {
      const fixture = await createVariantFormatFixture(request, {
        runId: uniqueRunId(),
        format: item.format,
        capacity: 3,
      });
      const hold = await createSeatHoldByApi(
        request,
        fixture.parent,
        item.configureHold(fixture),
      );
      if (item.format === "recurring_class") {
        const checkout = await createParentCheckoutByApi(
          request,
          fixture.parent,
          String(hold.id),
          fixture.offerId,
        );
        await completeCheckoutSessionByApi(
          request,
          String(checkout.checkout_session_id),
        );
      } else {
        await createPaymentIntentByApi(request, fixture.parent, String(hold.id));
      }

      const orgApi = new ApiClient(request, fixture.organizer.token);
      const customers = await orgApi.get<Array<Record<string, unknown>>>(
        "/org/customers",
      );
      const row = customers.find((customer) => customer.email === fixture.parent.email);
      expect(row?.confirmed_booking_count, item.format).toBe(
        item.expectedBookingCount,
      );
      expect(row?.active_enrollment_count, item.format).toBe(
        item.expectedEnrollmentCount,
      );
    }

    const allAttendees = await createVariantFormatFixture(request, {
      runId: uniqueRunId(),
      format: "one_time_event",
      capacity: 3,
      capacityCounts: "all_attendees",
      pricingUnit: "per_booking",
      price: "99.99",
    });
    const hold = await createSeatHoldByApi(request, allAttendees.parent, {
      variant_id: allAttendees.variantId,
      payment_option_id: allAttendees.upfrontOptionId,
      class_session_id: allAttendees.sessionIds[0],
      participants_count: 3,
      idempotency_key: `all-attendees-${uniqueRunId()}`,
    });
    expect(hold.capacity_units).toBe(3);
    expect(hold.amount_to_pay).toBe("99.99");
    await createPaymentIntentByApi(request, allAttendees.parent, String(hold.id));
  });

  test("RBAC blokuje akcje administracyjne i dopuszcza tylko właściwe role operacyjne", async ({
    request,
  }) => {
    const runId = uniqueRunId();
    const fixture = await createRecurringOfferFixture(request, {
      runId,
      capacity: 2,
    });
    const reception = await createOrgMemberByInvitationApi(
      request,
      fixture.organizer,
      runId,
      "reception",
      { locationScopeId: fixture.locationId },
    );
    const instructor = await createOrgMemberByInvitationApi(
      request,
      fixture.organizer,
      runId,
      "instructor",
    );
    const locationManager = await createOrgMemberByInvitationApi(
      request,
      fixture.organizer,
      runId,
      "location_manager",
      { locationScopeId: fixture.locationId },
    );

    const rows = [
      {
        role: "reception",
        user: reception,
        canViewCustomers: true,
        canManageOffers: true,
      },
      {
        role: "instructor",
        user: instructor,
        canViewCustomers: false,
        canManageOffers: false,
      },
      {
        role: "location_manager",
        user: locationManager,
        canViewCustomers: true,
        canManageOffers: true,
      },
    ];

    for (const row of rows) {
      const api = new ApiClient(request, row.user.token);
      await api.postExpectStatus(
        "/organizations/team/invite",
        {
          email: `${row.role}-forbidden-${runId}@e2e.nebula.homes`,
          role: "reception",
        },
        403,
      );
      await api.postExpectStatus(
        "/organizations/locations",
        {
          name: `Zakazana lokalizacja ${row.role}`,
          address: "ul. Zakazana 1",
          city: "Warszawa",
        },
        403,
      );

      const customersResponse = await request.get(`${apiURL}/org/customers`, {
        headers: { Authorization: `Bearer ${row.user.token}` },
      });
      expect(customersResponse.status(), `${row.role} customers`).toBe(
        row.canViewCustomers ? 200 : 403,
      );

      const offerResponse = await request.post(`${apiURL}/org/offers`, {
        headers: { Authorization: `Bearer ${row.user.token}` },
        data: {
          title: `Oferta roli ${row.role} ${runId}`,
          description: "RBAC E2E",
          category: "edu",
          meeting_format: "in_person",
        },
      });
      expect(offerResponse.status(), `${row.role} create offer`).toBe(
        row.canManageOffers ? 201 : 403,
      );
    }
  });

  test("marketplace filtruje po polskich znakach, wieku, dacie, godzinie i geolokalizacji", async ({
    page,
    request,
  }) => {
    const fixture = await createVariantFormatFixture(request, {
      runId: uniqueRunId(),
      format: "one_time_event",
      title: `E2E Żółć Łódź ${uniqueRunId()}`,
      capacity: 4,
      ageMin: 7,
      ageMax: 9,
    });
    const wrongCityFixture = await createVariantFormatFixture(request, {
      runId: uniqueRunId(),
      format: "one_time_event",
      title: `E2E Żółć Kraków ${uniqueRunId()}`,
      capacity: 4,
      ageMin: 7,
      ageMax: 9,
      city: "Kraków",
      lat: 50.0647,
      lng: 19.945,
    });
    const publicApi = new ApiClient(request);
    const sessions = await publicApi.get<Array<Record<string, unknown>>>(
      `/variants/${fixture.variantId}/class-sessions`,
    );
    const start = new Date(String(sessions[0]?.start_ts));
    const end = new Date(String(sessions[0]?.end_ts));
    const startLocal = formatInWarsaw(start);
    const endLocal = formatInWarsaw(end);
    const date = startLocal.date;
    const day = String(new Date(`${date}T12:00:00Z`).getUTCDay());

    const qResults = await listPublicOffers(request, {
      q: "Żółć Łódź",
      age_min: "7",
      age_max: "9",
      date,
      time_from: startLocal.time,
      time_to: endLocal.time,
      city: "Łódź",
      sort: "soonest",
    });
    expect(qResults.items.some((item) => item.id === fixture.offerId)).toBe(true);
    expect(qResults.items.some((item) => item.id === wrongCityFixture.offerId)).toBe(
      false,
    );

    const dayResults = await listPublicOffers(request, {
      q: "Żółć",
      day_of_week: day,
      time_from: startLocal.time,
      time_to: endLocal.time,
      lat: "51.7592",
      lng: "19.456",
      radius_km: "5",
      sort: "nearest",
    });
    expect(dayResults.items.some((item) => item.id === fixture.offerId)).toBe(true);

    const wrongDateResults = await listPublicOffers(request, {
      q: "Żółć Łódź",
      date: addDaysToIsoDate(date, 1),
      time_from: startLocal.time,
      time_to: endLocal.time,
    });
    expect(wrongDateResults.items.some((item) => item.id === fixture.offerId)).toBe(
      false,
    );

    const wrongTimeResults = await listPublicOffers(request, {
      q: "Żółć Łódź",
      date,
      time_from: "13:00",
      time_to: "14:00",
    });
    expect(wrongTimeResults.items.some((item) => item.id === fixture.offerId)).toBe(
      false,
    );

    const wrongRadiusResults = await listPublicOffers(request, {
      q: "Żółć Łódź",
      lat: "50.0647",
      lng: "19.945",
      radius_km: "1",
      sort: "nearest",
    });
    expect(wrongRadiusResults.items.some((item) => item.id === fixture.offerId)).toBe(
      false,
    );

    const wrongAge = await listPublicOffers(request, {
      q: "Żółć Łódź",
      age_min: "12",
      age_max: "13",
    });
    expect(wrongAge.items.some((item) => item.id === fixture.offerId)).toBe(false);

    await page.goto(
      `/all-activities?q=${encodeURIComponent("Żółć Łódź")}&ageMin=7&ageMax=9&date=${date}&timeFrom=${encodeURIComponent(startLocal.time)}&timeTo=${encodeURIComponent(endLocal.time)}&sort=soonest`,
    );
    await expect(
      page.getByRole("link", { name: `Zobacz ofertę: ${fixture.offerTitle}` }),
    ).toBeVisible();
  });

  test("sesja bez zapamiętaj mnie zostaje sesyjna, a logout blokuje chronione route", async ({
    page,
    request,
  }) => {
    const workspace = await createOrganizerShellFixture(request, uniqueRunId());

    await loginViaUi(page, workspace.organizer, "/dashboard", {
      rememberMe: false,
    });
    const cookies = await page.context().cookies();
    const uiCookie = cookies.find((cookie) => cookie.name === "kiddosy_logged_in");
    const refreshCookie = cookies.find(
      (cookie) => cookie.name === "kiddosy_refresh_token",
    );
    expect(uiCookie?.expires, "session UI login cookie").toBe(-1);
    expect(refreshCookie?.expires, "session refresh cookie").toBe(-1);

    await page.context().clearCookies();
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test("@responsive marketplace i kluczowe panele nie mają poziomego overflow", async ({
    browserName,
    page,
    request,
  }) => {
    test.skip(browserName !== "chromium", "root E2E używa Chromium");
    const fixture = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
      capacity: 2,
    });

    await page.goto(`/all-activities?q=${encodeURIComponent(fixture.offerTitle)}`);
    await expect(
      page.getByRole("link", { name: `Zobacz ofertę: ${fixture.offerTitle}` }),
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);

    if ((page.viewportSize()?.width ?? 1440) < 768) {
      return;
    }

    await loginViaUi(page, fixture.organizer, "/dashboard");
    for (const route of [
      "/dashboard",
      "/offers",
      "/calendar",
      "/customers",
      "/infrastructure",
      "/analytics",
      "/finances",
    ]) {
      await gotoAsLoggedIn(page, fixture.organizer, route);
      await expectNoHorizontalOverflow(page);
    }
  });
});

async function postSeatHoldRaw(
  request: APIRequestContext,
  user: TestUser,
  data: Record<string, unknown>,
) {
  return request.post(`${apiURL}/seat-holds`, {
    headers: { Authorization: `Bearer ${user.token}` },
    data,
  });
}

async function listPublicOffers(
  request: APIRequestContext,
  params: Record<string, string | number | boolean | undefined>,
) {
  const response = await request.get(`${apiURL}/offers`, {
    params: {
      limit: 100,
      has_available_sessions: true,
      timezone: "Europe/Warsaw",
      ...params,
    },
  });
  expect(response.status(), await response.text()).toBe(200);
  return (await response.json()) as {
    items: Array<{
      id: string;
      available_spots: number | null;
    }>;
  };
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const hasIntentionalHorizontalScroll = (element: Element) => {
      let current = element.parentElement;
      while (current && current !== document.body) {
        const styles = window.getComputedStyle(current);
        if (
          ["auto", "scroll"].includes(styles.overflowX) &&
          current.scrollWidth > current.clientWidth + 1
        ) {
          return true;
        }
        current = current.parentElement;
      }
      return false;
    };
    const offenders = Array.from(document.body.querySelectorAll("*"))
      .filter((element) => {
        if (hasIntentionalHorizontalScroll(element)) return false;
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && (rect.left < -1 || rect.right > width + 1);
      })
      .slice(0, 8)
      .map((element) => {
        const rect = element.getBoundingClientRect();
        const htmlElement = element as HTMLElement;
        return {
          tag: element.tagName.toLowerCase(),
          text: (htmlElement.innerText || htmlElement.getAttribute("aria-label") || "")
            .trim()
            .slice(0, 80),
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          width: Math.round(rect.width),
        };
      });
    return {
      documentOverflow:
        document.documentElement.scrollWidth - document.documentElement.clientWidth,
      offenders,
    };
  });

  expect(
    overflow.documentOverflow,
    `document horizontal overflow: ${JSON.stringify(overflow.offenders, null, 2)}`,
  ).toBeLessThanOrEqual(1);
  expect(overflow.offenders).toHaveLength(0);
}

function formatInWarsaw(value: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Warsaw",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";

  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    time: `${part("hour")}:${part("minute")}`,
  };
}

function addDaysToIsoDate(value: string, days: number) {
  const date = new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
