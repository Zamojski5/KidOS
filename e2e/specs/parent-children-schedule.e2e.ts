import { expect, test } from "@playwright/test";

import {
  ApiClient,
  completeMonthlyBookingByApi,
  createRecurringOfferFixture,
  uniqueRunId,
} from "../helpers/api";

type SessionJson = { id: string; start_ts: string };
type ScheduleJson = {
  session_id: string;
  child_id: string;
  title: string;
  category: string;
};

test.describe("KidOS E2E: grafik zajęć dzieci rodzica", () => {
  test("zapisane dziecko widać w grafiku na dzień jego sesji (API)", async ({
    request,
  }) => {
    const fx = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
    });
    // Recurring booking -> active enrollment for the eligible child.
    await completeMonthlyBookingByApi(request, fx);

    const api = new ApiClient(request, fx.parent.token);

    const sessions = await api.get<SessionJson[]>(
      `/variants/${fx.variantId}/class-sessions`,
    );
    expect(sessions.length).toBeGreaterThan(0);
    const first = sessions[0];
    // The endpoint windows days in Europe/Warsaw.
    const warsawDate = new Date(first.start_ts).toLocaleDateString("en-CA", {
      timeZone: "Europe/Warsaw",
    });

    const schedule = await api.get<ScheduleJson[]>(
      `/me/children-schedule?date=${warsawDate}`,
    );
    const item = schedule.find((s) => s.session_id === first.id);
    expect(item).toBeDefined();
    expect(item?.child_id).toBe(fx.children.eligible);
    expect(item?.title).toBe(fx.offerTitle);
  });

  test("grafik jest pusty w dniu bez sesji", async ({ request }) => {
    const fx = await createRecurringOfferFixture(request, {
      runId: uniqueRunId(),
    });
    await completeMonthlyBookingByApi(request, fx);
    const api = new ApiClient(request, fx.parent.token);

    // A date far in the past — no sessions scheduled.
    const schedule = await api.get<ScheduleJson[]>(
      "/me/children-schedule?date=2000-01-01",
    );
    expect(schedule).toHaveLength(0);
  });
});
