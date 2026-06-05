import { expect, test } from "@playwright/test";

import {
  ApiClient,
  createRecurringOfferFixture,
  uniqueRunId,
} from "../helpers/api";
import { gotoAsLoggedIn } from "../helpers/ui";

type FavoriteJson = { offer_id: string; title: string };

test.describe("KidOS E2E: ulubione oferty rodzica", () => {
  test("rodzic dodaje, listuje i usuwa ofertę z ulubionych (API)", async ({
    request,
  }) => {
    const fx = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
    });
    const api = new ApiClient(request, fx.parent.token);

    const added = await api.post<FavoriteJson>(
      "/users/me/favorites",
      { offer_id: fx.offerId },
      201,
    );
    expect(added.offer_id).toBe(fx.offerId);
    expect(added.title).toBe(fx.offerTitle);

    const list = await api.get<FavoriteJson[]>("/users/me/favorites");
    expect(list.some((f) => f.offer_id === fx.offerId)).toBe(true);

    await api.deleteExpectStatus(`/users/me/favorites/${fx.offerId}`, 204);

    const after = await api.get<FavoriteJson[]>("/users/me/favorites");
    expect(after.some((f) => f.offer_id === fx.offerId)).toBe(false);
  });

  test("ulubiona oferta pojawia się na stronie Ulubione i można ją odpiąć", async ({
    page,
    request,
  }) => {
    const fx = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
    });
    const api = new ApiClient(request, fx.parent.token);
    await api.post("/users/me/favorites", { offer_id: fx.offerId }, 201);

    await gotoAsLoggedIn(page, fx.parent, "/my-account/favorites");
    await expect(page.getByText(fx.offerTitle).first()).toBeVisible({
      timeout: 15_000,
    });

    // Un-heart removes it from the list.
    await page
      .getByRole("button", { name: "Usuń z ulubionych" })
      .first()
      .click();
    await expect(page.getByText(fx.offerTitle)).toHaveCount(0, {
      timeout: 15_000,
    });
  });
});
