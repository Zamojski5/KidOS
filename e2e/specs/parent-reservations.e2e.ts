import { expect, test } from "@playwright/test";

import {
  ApiClient,
  completeMonthlyBookingByApi,
  createRecurringOfferFixture,
  uniqueRunId,
} from "../helpers/api";
import { gotoAsLoggedIn } from "../helpers/ui";

type ReservationJson = {
  id: string;
  kind: "booking" | "enrollment";
  title: string;
  child_name: string;
  is_recurring: boolean;
  status: string;
  can_cancel: boolean;
};

test.describe("KidOS E2E: Moje rezerwacje rodzica", () => {
  test("aktywny zapis pojawia się w /me/reservations (API)", async ({
    request,
  }) => {
    const fx = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
    });
    await completeMonthlyBookingByApi(request, fx);

    const api = new ApiClient(request, fx.parent.token);
    const reservations = await api.get<ReservationJson[]>("/me/reservations");

    const item = reservations.find((r) => r.title === fx.offerTitle);
    expect(item).toBeDefined();
    expect(item?.kind).toBe("enrollment");
    expect(item?.is_recurring).toBe(true);
    expect(item?.can_cancel).toBe(true);
  });

  test("zapis jest widoczny na stronie Moje rezerwacje", async ({
    page,
    request,
  }) => {
    const fx = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
    });
    await completeMonthlyBookingByApi(request, fx);

    await gotoAsLoggedIn(page, fx.parent, "/my-account/bookings");
    await expect(page.getByText(fx.offerTitle).first()).toBeVisible({
      timeout: 15_000,
    });
  });
});
