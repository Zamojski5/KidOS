import { expect, test } from "@playwright/test";

import { ApiClient, registerUser, uniqueRunId } from "../helpers/api";
import { gotoAsLoggedIn } from "../helpers/ui";

type ChildJson = {
  id: string;
  first_name: string;
  last_name: string | null;
  gender: string | null;
  interests_json: string[] | null;
  allergies_json: string[] | null;
  health_notes: string | null;
  photo_url: string | null;
};

test.describe("KidOS E2E: onboarding rodzica — profil dziecka", () => {
  test("rodzic zakłada profil dziecka (imię, data urodzenia, płeć) i dane trafiają do API", async ({
    page,
    request,
  }) => {
    const runId = uniqueRunId();
    const parent = await registerUser(request, "parent", runId, "onbo");
    const parentApi = new ApiClient(request, parent.token);

    // Fresh parent has zero children -> /my-account renders the onboarding wizard.
    await gotoAsLoggedIn(page, parent, "/my-account");
    await expect(
      page.getByRole("heading", { name: "Ile dzieci posiadasz?" }),
    ).toBeVisible({ timeout: 15_000 });

    // Step 1 (count): default is 1 child -> advance.
    await page.getByRole("button", { name: "Dalej" }).click();

    // Step 2 (identity): name + date of birth + gender + photo selection.
    await expect(page.getByLabel("Imię i nazwisko")).toBeVisible();
    await page.getByLabel("Imię i nazwisko").fill("Zosia Kowalska");

    // Date of birth via the custom picker (month/year selects + day grid).
    await page.locator("#ob-dob").click();
    await page.getByLabel("Rok").selectOption("2018");
    await page.getByLabel("Miesiąc").selectOption({ label: "Maj" });
    await page.getByRole("button", { name: "15", exact: true }).click();
    await expect(page.locator("#ob-dob")).toContainText("15.05.2018");

    // Gender pill.
    await page.getByRole("button", { name: "Chłopiec" }).click();

    // Photo selection — exercise the avatar component (local preview switches to
    // "Kliknij, aby zmienić"). The browser->storage upload itself is best-effort;
    // the real upload pipeline is asserted server-side in the next test.
    await page.locator('input[type="file"]').setInputFiles({
      name: "zosia.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
    await expect(page.getByText("Kliknij, aby zmienić")).toBeVisible();

    await page.getByRole("button", { name: "Dalej" }).click();

    // Step 3 (interests): pick one interest chip.
    await page.getByRole("checkbox", { name: "Szachy" }).click();
    await page.getByRole("button", { name: "Dalej" }).click();

    // Step 4 (safety): pick one allergy + fill the free-text note.
    await page.getByRole("checkbox", { name: "Orzechy" }).click();
    await page
      .locator("#ob-safety-notes")
      .fill("Inhalator w plecaku, kontakt: mama 600100200");
    await page.getByRole("button", { name: "Dalej" }).click();

    // Payment (skip) -> finish.
    await page.getByRole("button", { name: "Pomiń" }).click();
    await page.getByRole("button", { name: "Zakończ" }).click();

    // The child is persisted for real via POST /users/me/children.
    await expect
      .poll(
        async () => {
          const children = await parentApi.get<ChildJson[]>(
            "/users/me/children",
          );
          return children.length;
        },
        { timeout: 15_000, message: "child saved via onboarding" },
      )
      .toBeGreaterThan(0);

    const children = await parentApi.get<ChildJson[]>("/users/me/children");
    expect(children).toHaveLength(1);
    expect(children[0].first_name).toBe("Zosia");
    expect(children[0].last_name).toBe("Kowalska");
    expect(children[0].gender).toBe("boy");
    // Structured interests + allergies + (decrypted) health note round-trip.
    expect(children[0].interests_json ?? []).toContain("Szachy");
    expect(children[0].allergies_json ?? []).toContain("Orzechy");
    expect(children[0].health_notes).toContain("Inhalator w plecaku");

    // The new child shows up on the "Moje dzieci" page.
    await page.goto("/my-account/children");
    await expect(page.getByText("Zosia").first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("zdjęcie dziecka przechodzi pełny pipeline presigned PUT -> confirm -> presigned GET", async ({
    request,
  }) => {
    const runId = uniqueRunId();
    const parent = await registerUser(request, "parent", runId, "foto");
    const parentApi = new ApiClient(request, parent.token);

    const child = await parentApi.post<ChildJson>("/users/me/children", {
      first_name: "Foto",
      last_name: "E2E",
      date_of_birth: "2018-01-01",
    });
    expect(child.photo_url).toBeNull();

    // 1) presigned PUT URL (private child key)
    const upload = await parentApi.post<{
      url: string;
      key: string;
      expires_in: number;
    }>(
      `/users/me/children/${child.id}/photo/upload-url`,
      { content_type: "image/jpeg" },
      200,
    );
    expect(upload.key).toBe(`children/${child.id}/photo.jpg`);

    // 2) upload the bytes straight to storage (server-side reach, no browser CORS)
    const put = await request.put(upload.url, {
      data: Buffer.from("fake-image-bytes"),
      headers: { "Content-Type": "image/jpeg" },
    });
    expect(put.ok(), `PUT to storage failed: ${put.status()}`).toBeTruthy();

    // 3) confirm -> photo_key persisted, response carries a presigned GET URL
    const confirmed = await parentApi.post<ChildJson>(
      `/users/me/children/${child.id}/photo/confirm`,
      { key: upload.key },
      200,
    );
    expect(confirmed.photo_url).toBeTruthy();

    // 4) subsequent reads also expose the presigned photo URL
    const fetched = await parentApi.get<ChildJson>(
      `/users/me/children/${child.id}`,
    );
    expect(fetched.photo_url).toBeTruthy();
  });
});
