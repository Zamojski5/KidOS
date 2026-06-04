import {
  expect,
  type APIRequestContext,
  type APIResponse,
} from "@playwright/test";

export const apiURL =
  process.env.E2E_API_URL ?? "http://127.0.0.1:18000/api/v1";
export const frontendURL =
  process.env.E2E_FRONTEND_URL ?? "http://127.0.0.1:13000";
export const e2eSecret = process.env.E2E_SECRET ?? "e2e-local-secret";

export type TestUser = {
  email: string;
  password: string;
  token: string;
  id: string;
};

export type TestOfferFixture = {
  organizer: TestUser;
  parent: TestUser;
  orgId: string;
  offerId: string;
  offerTitle: string;
  variantId: string;
  monthlyOptionId: string;
  semesterOptionId: string;
  locationId: string;
  roomId: string;
  instructorId: string;
  children: {
    eligible: string;
    secondEligible?: string;
    tooOld?: string;
    tooYoung?: string;
  };
};

export type TestVariantFormat =
  | "recurring_class"
  | "one_time_event"
  | "multi_day_event"
  | "appointment_slots";

export type TestVariantFixture = TestOfferFixture & {
  format: TestVariantFormat;
  upfrontOptionId: string;
  sessionIds: string[];
  sessionGroupId?: string;
};

export type OrganizerWorkspaceFixture = {
  organizer: TestUser;
  orgId: string;
  locationId: string;
  locationName: string;
  roomId: string;
  roomName: string;
  instructorId: string;
  instructorName: string;
};

export type OrganizerShellFixture = {
  organizer: TestUser;
  orgId: string;
  orgName: string;
};

export type ParentChildrenFixture = {
  parent: TestUser;
  children: {
    eligible: string;
    secondEligible?: string;
  };
};

export class ApiClient {
  constructor(
    private readonly request: APIRequestContext,
    private readonly token?: string,
  ) {}

  async get<T>(path: string, expected = 200): Promise<T> {
    const response = await this.request.get(`${apiURL}${path}`, {
      headers: this.headers(),
    });
    await expectApiStatus(response, `GET ${path}`, expected);
    return (await response.json()) as T;
  }

  async post<T>(path: string, data?: unknown, expected = 201): Promise<T> {
    const response = await this.request.post(`${apiURL}${path}`, {
      data,
      headers: this.headers(),
    });
    await expectApiStatus(response, `POST ${path}`, expected);
    return (await response.json()) as T;
  }

  async patch<T>(path: string, data?: unknown, expected = 200): Promise<T> {
    const response = await this.request.patch(`${apiURL}${path}`, {
      data,
      headers: this.headers(),
    });
    await expectApiStatus(response, `PATCH ${path}`, expected);
    return (await response.json()) as T;
  }

  async postExpectStatus(path: string, data: unknown, expected: number) {
    const response = await this.request.post(`${apiURL}${path}`, {
      data,
      headers: this.headers(),
    });
    await expectApiStatus(response, `POST ${path}`, expected);
    return response;
  }

  async patchExpectStatus(path: string, data: unknown, expected: number) {
    const response = await this.request.patch(`${apiURL}${path}`, {
      data,
      headers: this.headers(),
    });
    await expectApiStatus(response, `PATCH ${path}`, expected);
    return response;
  }

  async deleteExpectStatus(path: string, expected: number) {
    const response = await this.request.delete(`${apiURL}${path}`, {
      headers: this.headers(),
    });
    await expectApiStatus(response, `DELETE ${path}`, expected);
    return response;
  }

  private headers(): Record<string, string> | undefined {
    return this.token ? { Authorization: `Bearer ${this.token}` } : undefined;
  }
}

type JsonRecord = Record<string, unknown>;

async function expectApiStatus(
  response: APIResponse,
  label: string,
  expected: number,
) {
  if (response.status() === expected) return;
  const body = await response.text();
  expect(response.status(), `${label}\n${body}`).toBe(expected);
}

function isoInDays(days: number, hour: number, minute = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

function dateInDays(days: number): string {
  return isoInDays(days, 12).slice(0, 10);
}

export function uniqueRunId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function createServiceAdmin(
  request: APIRequestContext,
  runId: string,
): Promise<TestUser> {
  const email = `service-admin-${runId}@e2e.nebula.homes`;
  const password = "KidosE2e2026!StrongAccess";
  const response = await request.post(`${apiURL}/e2e/admin/service-admin`, {
    headers: { "x-e2e-secret": e2eSecret },
    data: { email, password },
  });
  await expectApiStatus(response, "POST /e2e/admin/service-admin", 200);
  const admin = (await response.json()) as { id: string; email: string };
  return {
    email: admin.email,
    password,
    token: "",
    id: admin.id,
  };
}

export async function registerUser(
  request: APIRequestContext,
  role: "organizer" | "parent",
  runId: string,
  label: string,
): Promise<TestUser> {
  const email = `${label}-${runId}@e2e.nebula.homes`;
  return registerUserWithEmail(request, role, email);
}

export async function registerUserWithEmail(
  request: APIRequestContext,
  role: "organizer" | "parent",
  email: string,
): Promise<TestUser> {
  const password = "KidosE2e2026!StrongAccess";
  const api = new ApiClient(request);
  const response = await api.post<{
    user: { id: string; email: string };
    tokens: { access_token: string };
  }>(
    "/auth/register",
    {
      email,
      password,
      role,
      consent_terms: true,
      consent_marketing: false,
    },
    201,
  );
  await waitForAuthToken(request, response.tokens.access_token);
  return {
    email: response.user.email,
    password,
    token: response.tokens.access_token,
    id: response.user.id,
  };
}

async function waitForAuthToken(request: APIRequestContext, token: string) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const response = await request.get(`${apiURL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.status() === 200) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const response = await request.get(`${apiURL}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  await expectApiStatus(response, "GET /auth/me after register", 200);
}

export async function createRecurringOfferFixture(
  request: APIRequestContext,
  options: {
    runId: string;
    capacity?: number;
    ageMin?: number;
    ageMax?: number;
    parentLabel?: string;
    childBirthDate?: string;
    withSecondEligibleChild?: boolean;
    withTooOldChild?: boolean;
    withTooYoungChild?: boolean;
    publish?: boolean;
  },
): Promise<TestOfferFixture> {
  const capacity = options.capacity ?? 3;
  const ageMin = options.ageMin ?? 6;
  const ageMax = options.ageMax ?? 8;
  const organizer = await registerUser(
    request,
    "organizer",
    options.runId,
    "organizer",
  );
  const parent = await registerUser(
    request,
    "parent",
    options.runId,
    options.parentLabel ?? "parent",
  );

  const orgApi = new ApiClient(request, organizer.token);
  const parentApi = new ApiClient(request, parent.token);

  const org = await orgApi.post<JsonRecord>("/organizations/register", {
    name: `E2E Studio ${options.runId}`,
    type: "spolka",
    nip: `52${options.runId.replace(/\D/g, "").slice(-8).padStart(8, "0")}`,
    description: "Organizacja utworzona przez test E2E.",
  });
  const location = await orgApi.post<JsonRecord>("/organizations/locations", {
    name: `E2E Lokalizacja ${options.runId}`,
    address: "ul. Testowa 12",
    city: "Warszawa",
    amenities_json: ["parking", "wifi", "toilet"],
    lat: 52.2297,
    lng: 21.0122,
  });
  const room = await orgApi.post<JsonRecord>("/organizations/resources", {
    name: `Sala E2E ${options.runId}`,
    type: "sala",
    location_id: location.id,
    attributes_json: {
      capacity,
      equipment: ["maty", "projektor", "klocki"],
    },
  });
  const instructor = await orgApi.post<JsonRecord>("/organizations/resources", {
    name: `Instruktor E2E ${options.runId}`,
    type: "instructor",
    attributes_json: {
      specialties: ["robotyka", "angielski"],
    },
  });

  const offerTitle = `E2E Robotyka ${options.runId}`;
  const offer = await orgApi.post<JsonRecord>("/org/offers", {
    title: offerTitle,
    description:
      "Pełny scenariusz E2E: oferta, grupa, płatność rodzica i widoki organizatora.",
    category: "edu",
    age_min: ageMin,
    age_max: ageMax,
    tags_json: ["e2e", "robotyka"],
    subcategory_ids_json: ["robotics"],
    meeting_format: "in_person",
  });
  const variant = await orgApi.post<JsonRecord>("/org/variants", {
    offer_id: offer.id,
    name: `Grupa ${ageMin}-${ageMax} lat`,
    format: "recurring_class",
    age_min: ageMin,
    age_max: ageMax,
    capacity_max: capacity,
    capacity_scope: "per_session",
    capacity_counts: "children_only",
    waitlist_enabled: true,
    pricing_unit: "per_person",
    price: "500.00",
    max_participants_per_booking: 2,
    supervision_mode: "required",
    materials_policy: "Materiały zapewnia organizator.",
  });
  const billingOptions = variant.billing_options as JsonRecord[];
  const monthlyOption = billingOptions.find(
    (option) => option.kind === "monthly_subscription",
  );
  const semesterOption = billingOptions.find(
    (option) => option.kind === "semester_upfront",
  );
  expect(monthlyOption, "monthly billing option").toBeTruthy();
  expect(semesterOption, "semester billing option").toBeTruthy();

  await orgApi.post<JsonRecord[]>("/org/class-sessions/generate", {
    variant_id: variant.id,
    sessions: [
      {
        start_ts: isoInDays(2, 16),
        end_ts: isoInDays(2, 17),
        location_id: location.id,
        resource_ids: [room.id, instructor.id],
      },
      {
        start_ts: isoInDays(3, 16),
        end_ts: isoInDays(3, 17),
        location_id: location.id,
        resource_ids: [room.id, instructor.id],
      },
    ],
  });
  if (options.publish !== false) {
    const publishResponse = await request.post(
      `${apiURL}/org/offers/${offer.id}/publish-free`,
      {
        headers: { Authorization: `Bearer ${organizer.token}` },
      },
    );
    expect(
      [201, 409],
      `POST /org/offers/${String(offer.id)}/publish-free\n${await publishResponse.text()}`,
    ).toContain(publishResponse.status());
    if (publishResponse.status() === 409) {
      await orgApi.post<JsonRecord>(`/org/offers/${offer.id}/publish`, {}, 200);
    }
  }

  const eligibleChild = await parentApi.post<JsonRecord>("/users/me/children", {
    first_name: "Zosia",
    last_name: "E2E",
    date_of_birth: options.childBirthDate ?? "2018-01-01",
    notes: "Dziecko testowe E2E",
    consent_data_processing: true,
    consent_last_name_visible: true,
    consent_health_data: true,
  });
  await waitForChildVisible(request, parent.token, String(eligibleChild.id));
  const children: TestOfferFixture["children"] = {
    eligible: String(eligibleChild.id),
  };
  if (options.withSecondEligibleChild) {
    const secondEligible = await parentApi.post<JsonRecord>(
      "/users/me/children",
      {
        first_name: "Tomek",
        last_name: "E2E",
        date_of_birth: options.childBirthDate ?? "2018-01-01",
        notes: "Drugie dziecko testowe E2E",
        consent_data_processing: true,
        consent_last_name_visible: true,
        consent_health_data: true,
      },
    );
    await waitForChildVisible(request, parent.token, String(secondEligible.id));
    children.secondEligible = String(secondEligible.id);
  }
  if (options.withTooOldChild) {
    const tooOld = await parentApi.post<JsonRecord>("/users/me/children", {
      first_name: "Jan",
      last_name: "ZaStarszy",
      date_of_birth: "2012-01-01",
      consent_data_processing: true,
    });
    await waitForChildVisible(request, parent.token, String(tooOld.id));
    children.tooOld = String(tooOld.id);
  }
  if (options.withTooYoungChild) {
    const tooYoung = await parentApi.post<JsonRecord>("/users/me/children", {
      first_name: "Maja",
      last_name: "ZaMloda",
      date_of_birth: "2022-01-01",
      consent_data_processing: true,
    });
    await waitForChildVisible(request, parent.token, String(tooYoung.id));
    children.tooYoung = String(tooYoung.id);
  }

  return {
    organizer,
    parent,
    orgId: String(org.id),
    offerId: String(offer.id),
    offerTitle,
    variantId: String(variant.id),
    monthlyOptionId: String(monthlyOption?.id),
    semesterOptionId: String(semesterOption?.id),
    locationId: String(location.id),
    roomId: String(room.id),
    instructorId: String(instructor.id),
    children,
  };
}

export async function createOrganizerWorkspaceFixture(
  request: APIRequestContext,
  runId: string,
): Promise<OrganizerWorkspaceFixture> {
  const organizer = await registerUser(
    request,
    "organizer",
    runId,
    "organizer",
  );
  const orgApi = new ApiClient(request, organizer.token);

  const org = await orgApi.post<JsonRecord>("/organizations/register", {
    name: `E2E Studio ${runId}`,
    type: "spolka",
    nip: `72${runId.replace(/\D/g, "").slice(-8).padStart(8, "0")}`,
    description: "Organizacja utworzona przez test E2E buildera.",
  });
  const locationName = `E2E Lokalizacja ${runId}`;
  const location = await orgApi.post<JsonRecord>("/organizations/locations", {
    name: locationName,
    address: "ul. Buildera 8",
    city: "Warszawa",
    amenities_json: ["parking", "wifi"],
    lat: 52.2297,
    lng: 21.0122,
  });
  const roomName = `Sala E2E ${runId}`;
  const room = await orgApi.post<JsonRecord>("/organizations/resources", {
    name: roomName,
    type: "sala",
    location_id: location.id,
    attributes_json: {
      capacity: 6,
      equipment: ["projektor", "maty"],
    },
  });
  const instructorName = `Instruktor E2E ${runId}`;
  const instructor = await orgApi.post<JsonRecord>("/organizations/resources", {
    name: instructorName,
    type: "instructor",
    attributes_json: {
      specialties: ["robotyka"],
    },
  });

  return {
    organizer,
    orgId: String(org.id),
    locationId: String(location.id),
    locationName,
    roomId: String(room.id),
    roomName,
    instructorId: String(instructor.id),
    instructorName,
  };
}

export async function createOrganizerShellFixture(
  request: APIRequestContext,
  runId: string,
): Promise<OrganizerShellFixture> {
  const organizer = await registerUser(
    request,
    "organizer",
    runId,
    "organizer",
  );
  const orgApi = new ApiClient(request, organizer.token);
  const orgName = `E2E Studio ${runId}`;

  const org = await orgApi.post<JsonRecord>("/organizations/register", {
    name: orgName,
    type: "spolka",
    nip: `81${runId.replace(/\D/g, "").slice(-8).padStart(8, "0")}`,
    description: "Organizacja utworzona przez test E2E buildera.",
  });

  return {
    organizer,
    orgId: String(org.id),
    orgName,
  };
}

export async function createParentChildrenFixture(
  request: APIRequestContext,
  runId: string,
  options?: {
    parentLabel?: string;
    childBirthDate?: string;
    withSecondEligibleChild?: boolean;
  },
): Promise<ParentChildrenFixture> {
  const parent = await registerUser(
    request,
    "parent",
    runId,
    options?.parentLabel ?? "parent",
  );
  const parentApi = new ApiClient(request, parent.token);

  const eligibleChild = await parentApi.post<JsonRecord>("/users/me/children", {
    first_name: "Zosia",
    last_name: "E2E",
    date_of_birth: options?.childBirthDate ?? "2018-01-01",
    notes: "Dziecko testowe E2E",
    consent_data_processing: true,
    consent_last_name_visible: true,
    consent_health_data: true,
  });
  await waitForChildVisible(request, parent.token, String(eligibleChild.id));

  const children: ParentChildrenFixture["children"] = {
    eligible: String(eligibleChild.id),
  };

  if (options?.withSecondEligibleChild) {
    const secondEligible = await parentApi.post<JsonRecord>(
      "/users/me/children",
      {
        first_name: "Tomek",
        last_name: "E2E",
        date_of_birth: options.childBirthDate ?? "2018-01-01",
        notes: "Drugie dziecko testowe E2E",
        consent_data_processing: true,
        consent_last_name_visible: true,
        consent_health_data: true,
      },
    );
    await waitForChildVisible(request, parent.token, String(secondEligible.id));
    children.secondEligible = String(secondEligible.id);
  }

  return { parent, children };
}

export async function createParentForExistingOffer(
  request: APIRequestContext,
  label: string,
  options?: {
    childFirstName?: string;
    childBirthDate?: string;
    withSecondEligibleChild?: boolean;
  },
) {
  const runId = uniqueRunId();
  const user = await registerUser(request, "parent", runId, label);
  const parentApi = new ApiClient(request, user.token);
  const child = await parentApi.post<JsonRecord>("/users/me/children", {
    first_name: options?.childFirstName ?? "Mila",
    last_name: "E2E",
    date_of_birth: options?.childBirthDate ?? "2018-01-01",
    consent_data_processing: true,
    consent_last_name_visible: true,
    consent_health_data: true,
  });
  await waitForChildVisible(request, user.token, String(child.id));

  let secondChild: JsonRecord | undefined;
  if (options?.withSecondEligibleChild) {
    secondChild = await parentApi.post<JsonRecord>("/users/me/children", {
      first_name: "Tomek",
      last_name: "E2E",
      date_of_birth: options.childBirthDate ?? "2018-01-01",
      consent_data_processing: true,
      consent_last_name_visible: true,
      consent_health_data: true,
    });
    await waitForChildVisible(request, user.token, String(secondChild.id));
  }

  return {
    user,
    child,
    secondChild,
  };
}

export async function createOrgMemberByInvitationApi(
  request: APIRequestContext,
  admin: TestUser,
  runId: string,
  role: "reception" | "instructor" | "location_manager",
  options?: { locationScopeId?: string },
): Promise<TestUser> {
  const email = `${role}-${runId}@e2e.nebula.homes`;
  const orgApi = new ApiClient(request, admin.token);
  await orgApi.post<JsonRecord>("/organizations/team/invite", {
    email,
    role,
    location_scope_id: options?.locationScopeId ?? null,
  });
  const token = await getE2EInvitationTokenByEmail(request, email);
  const invited = await registerUserWithEmail(request, "organizer", email);
  const invitedApi = new ApiClient(request, invited.token);
  await invitedApi.post<JsonRecord>("/auth/invitations/accept", { token }, 200);
  return invited;
}

export async function createVariantFormatFixture(
  request: APIRequestContext,
  options: {
    runId: string;
    format: TestVariantFormat;
    title?: string;
    capacity?: number;
    price?: string;
    pricingUnit?: "per_person" | "per_booking";
    capacityCounts?: "children_only" | "all_attendees";
    ageMin?: number;
    ageMax?: number;
    city?: string;
    lat?: number;
    lng?: number;
    childBirthDate?: string;
    publish?: boolean;
  },
): Promise<TestVariantFixture> {
  const capacity = options.capacity ?? 3;
  const ageMin = options.ageMin ?? 6;
  const ageMax = options.ageMax ?? 8;
  const organizer = await registerUser(
    request,
    "organizer",
    options.runId,
    "organizer",
  );
  const parent = await registerUser(request, "parent", options.runId, "parent");
  const orgApi = new ApiClient(request, organizer.token);
  const parentApi = new ApiClient(request, parent.token);

  const org = await orgApi.post<JsonRecord>("/organizations/register", {
    name: `E2E Format Studio ${options.runId}`,
    type: "spolka",
    nip: `93${options.runId.replace(/\D/g, "").slice(-8).padStart(8, "0")}`,
    description: "Organizacja do macierzy formatów E2E.",
  });
  const location = await orgApi.post<JsonRecord>("/organizations/locations", {
    name: `${options.city ?? "Łódź"} Sala ${options.runId}`,
    address: "ul. Żółta 7",
    city: options.city ?? "Łódź",
    amenities_json: ["parking", "wifi", "toilet"],
    lat: options.lat ?? 51.7592,
    lng: options.lng ?? 19.456,
  });
  const room = await orgApi.post<JsonRecord>("/organizations/resources", {
    name: `Sala Format ${options.runId}`,
    type: "sala",
    location_id: location.id,
    attributes_json: { capacity, equipment: ["maty", "projektor"] },
  });
  const instructor = await orgApi.post<JsonRecord>("/organizations/resources", {
    name: `Prowadzący Format ${options.runId}`,
    type: "instructor",
    attributes_json: { specialties: ["robotyka"] },
  });
  const offerTitle =
    options.title ?? `E2E Żółć Format ${options.format} ${options.runId}`;
  const offer = await orgApi.post<JsonRecord>("/org/offers", {
    title: offerTitle,
    description:
      "Oferta do macierzy formatów, filtrów i brzegowych przypadków E2E.",
    category: options.format === "one_time_event" ? "art" : "edu",
    age_min: ageMin,
    age_max: ageMax,
    tags_json: ["e2e", "żółć", "Łódź"],
    subcategory_ids_json: ["robotics"],
    meeting_format: "in_person",
  });
  const variant = await orgApi.post<JsonRecord>("/org/variants", {
    offer_id: offer.id,
    name: `Plan ${options.format} ${ageMin}-${ageMax}`,
    format: options.format,
    age_min: ageMin,
    age_max: ageMax,
    capacity_max: capacity,
    capacity_scope:
      options.format === "recurring_class" ? "per_session" : "per_session",
    capacity_counts: options.capacityCounts ?? "children_only",
    waitlist_enabled: true,
    pricing_unit: options.pricingUnit ?? "per_person",
    price: options.price ?? "123.45",
    max_participants_per_booking: 4,
    supervision_mode: "required",
    materials_policy: "Materiały zapewnia organizator.",
    slot_duration_minutes:
      options.format === "appointment_slots" ? 45 : undefined,
    buffer_minutes: options.format === "appointment_slots" ? 15 : 0,
  });
  const billingOptions = variant.billing_options as JsonRecord[];
  const upfrontOption = billingOptions.find(
    (option) => option.kind === "upfront",
  );
  const monthlyOption = billingOptions.find(
    (option) => option.kind === "monthly_subscription",
  );
  const semesterOption = billingOptions.find(
    (option) => option.kind === "semester_upfront",
  );
  const primaryOption = upfrontOption ?? monthlyOption ?? semesterOption;
  if (options.format === "recurring_class") {
    expect(monthlyOption, "recurring monthly billing option").toBeTruthy();
    expect(semesterOption, "recurring semester billing option").toBeTruthy();
  } else {
    expect(
      upfrontOption,
      `${options.format} upfront billing option`,
    ).toBeTruthy();
  }
  expect(primaryOption, "primary billing option").toBeTruthy();

  const sessionPayload =
    options.format === "multi_day_event"
      ? {
          variant_id: variant.id,
          sessions: [
            {
              start_ts: isoInDays(20, 10),
              end_ts: isoInDays(20, 12),
              location_id: location.id,
              resource_ids: [room.id, instructor.id],
            },
            {
              start_ts: isoInDays(21, 10),
              end_ts: isoInDays(21, 12),
              location_id: location.id,
              resource_ids: [room.id, instructor.id],
            },
          ],
          session_group: {
            name: `Turnus ${options.runId}`,
            starts_on: dateInDays(20),
            ends_on: dateInDays(21),
          },
        }
      : {
          variant_id: variant.id,
          sessions: [
            {
              start_ts: isoInDays(20, 10),
              end_ts: isoInDays(20, 12),
              location_id: location.id,
              resource_ids: [room.id, instructor.id],
            },
          ],
        };
  const sessions = await orgApi.post<JsonRecord[]>(
    "/org/class-sessions/generate",
    sessionPayload,
  );
  const sessionGroupId =
    sessions.find((session) => session.session_group_id)?.session_group_id ??
    undefined;

  if (options.publish !== false) {
    const publishResponse = await request.post(
      `${apiURL}/org/offers/${offer.id}/publish-free`,
      {
        headers: { Authorization: `Bearer ${organizer.token}` },
      },
    );
    expect(
      [200, 201, 409],
      `POST /org/offers/${String(offer.id)}/publish-free\n${await publishResponse.text()}`,
    ).toContain(publishResponse.status());
    if (publishResponse.status() === 409) {
      await orgApi.post<JsonRecord>(`/org/offers/${offer.id}/publish`, {}, 200);
    }
  }

  const eligibleChild = await parentApi.post<JsonRecord>("/users/me/children", {
    first_name: "Zosia",
    last_name: "Format",
    date_of_birth: options.childBirthDate ?? "2018-01-01",
    consent_data_processing: true,
    consent_last_name_visible: true,
    consent_health_data: true,
  });
  await waitForChildVisible(request, parent.token, String(eligibleChild.id));

  return {
    organizer,
    parent,
    orgId: String(org.id),
    offerId: String(offer.id),
    offerTitle,
    variantId: String(variant.id),
    monthlyOptionId: String(monthlyOption?.id ?? primaryOption?.id),
    semesterOptionId: String(semesterOption?.id ?? primaryOption?.id),
    upfrontOptionId: String(upfrontOption?.id ?? primaryOption?.id),
    locationId: String(location.id),
    roomId: String(room.id),
    instructorId: String(instructor.id),
    children: { eligible: String(eligibleChild.id) },
    format: options.format,
    sessionIds: sessions.map((session) => String(session.id)),
    sessionGroupId: sessionGroupId ? String(sessionGroupId) : undefined,
  };
}

export async function waitForChildVisible(
  request: APIRequestContext,
  token: string,
  childId: string,
) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const response = await request.get(`${apiURL}/users/me/children`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.status() === 200) {
      const children = (await response.json()) as JsonRecord[];
      if (children.some((child) => String(child.id) === childId)) return;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const response = await request.get(`${apiURL}/users/me/children`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  await expectApiStatus(
    response,
    "GET /users/me/children after child create",
    200,
  );
  const children = (await response.json()) as JsonRecord[];
  expect(
    children.some((child) => String(child.id) === childId),
    `child ${childId} is visible to parent`,
  ).toBe(true);
}

export async function completeMonthlyBookingByApi(
  request: APIRequestContext,
  fixture: TestOfferFixture,
  childId = fixture.children.eligible,
) {
  const parentApi = new ApiClient(request, fixture.parent.token);
  const hold = await parentApi.post<JsonRecord>("/seat-holds", {
    variant_id: fixture.variantId,
    payment_option_id: fixture.monthlyOptionId,
    child_ids: [childId],
    idempotency_key: `e2e-hold-${uniqueRunId()}`,
  });
  const checkout = await parentApi.post<JsonRecord>("/payments/checkout", {
    hold_id: hold.id,
    success_url: `${frontendURL}/my-account/bookings?checkout_session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${frontendURL}/offers/${fixture.offerId}?cancel_hold_id=${hold.id}`,
  });
  const response = await request.post(
    `${apiURL}/e2e/payments/checkout/${checkout.checkout_session_id}/complete`,
    {
      headers: { "x-e2e-secret": e2eSecret },
    },
  );
  await expectApiStatus(response, "complete E2E checkout", 200);
  return { hold, checkout };
}

export async function createSeatHoldByApi(
  request: APIRequestContext,
  user: TestUser,
  data: {
    variant_id: string;
    payment_option_id?: string;
    class_session_id?: string;
    session_group_id?: string;
    child_ids?: string[];
    participants_count?: number;
    idempotency_key?: string;
  },
  expected = 201,
) {
  const response = await request.post(`${apiURL}/seat-holds`, {
    headers: { Authorization: `Bearer ${user.token}` },
    data,
  });
  await expectApiStatus(response, "POST /seat-holds", expected);
  return (await response.json()) as JsonRecord;
}

export async function createParentCheckoutByApi(
  request: APIRequestContext,
  user: TestUser,
  holdId: string,
  offerId: string,
) {
  const parentApi = new ApiClient(request, user.token);
  return parentApi.post<JsonRecord>("/payments/checkout", {
    hold_id: holdId,
    success_url: `${frontendURL}/my-account/bookings?checkout_session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${frontendURL}/offers/${offerId}?cancel_hold_id=${holdId}`,
  });
}

export async function createPaymentIntentByApi(
  request: APIRequestContext,
  user: TestUser,
  holdId: string,
) {
  const parentApi = new ApiClient(request, user.token);
  return parentApi.post<JsonRecord>("/payments/intent", {
    hold_id: holdId,
  });
}

export async function completeCheckoutSessionByApi(
  request: APIRequestContext,
  sessionId: string,
) {
  const response = await request.post(
    `${apiURL}/e2e/payments/checkout/${sessionId}/complete`,
    {
      headers: { "x-e2e-secret": e2eSecret },
    },
  );
  await expectApiStatus(response, "complete E2E checkout", 200);
}

export async function expireE2ECheckoutByApi(
  request: APIRequestContext,
  sessionId: string,
) {
  const response = await request.post(
    `${apiURL}/e2e/payments/checkout/${sessionId}/expire`,
    {
      headers: { "x-e2e-secret": e2eSecret },
    },
  );
  await expectApiStatus(response, "expire E2E checkout", 200);
}

export async function createOrgBillingCheckoutByApi(
  request: APIRequestContext,
  organizer: TestUser,
  options: {
    productCode: string;
    offerId?: string;
    successPath: string;
    cancelPath?: string;
  },
): Promise<{
  checkout_url: string;
  provider_session_id: string;
  transaction_id: string;
}> {
  const orgApi = new ApiClient(request, organizer.token);
  const checkout = await orgApi.post<{
    checkout_url: string;
    provider_session_id: string;
    transaction_id: string;
  }>("/org/billing/checkout", {
    product_code: options.productCode,
    offer_id: options.offerId ?? null,
    success_url: `${frontendURL}${options.successPath}`,
    cancel_url: `${frontendURL}${options.cancelPath ?? "/offers"}`,
  });
  expect(
    checkout.provider_session_id,
    "E2E org billing checkout session",
  ).toMatch(/^cs_e2e_billing_/);
  return checkout;
}

export async function getE2EInvitationTokenByEmail(
  request: APIRequestContext,
  email: string,
): Promise<string> {
  const response = await request.get(
    `${apiURL}/e2e/organizations/invitations/token`,
    {
      headers: { "x-e2e-secret": e2eSecret },
      params: { email },
    },
  );
  await expectApiStatus(response, "GET E2E invitation token", 200);
  const body = (await response.json()) as { token?: string };
  expect(body.token, "invitation token").toBeTruthy();
  return String(body.token);
}

export async function expectCustomerAggregate(
  request: APIRequestContext,
  fixture: TestOfferFixture,
  expected: Partial<{
    active_enrollment_count: number;
    confirmed_booking_count: number;
    total_paid: string;
  }>,
) {
  const orgApi = new ApiClient(request, fixture.organizer.token);
  const rows = await orgApi.get<JsonRecord[]>("/org/customers");
  const row = rows.find((item) => item.email === fixture.parent.email);
  expect(row, "customer aggregate row").toBeTruthy();
  for (const [key, value] of Object.entries(expected)) {
    expect(row?.[key], `customer aggregate ${key}`).toBe(value);
  }
  return row;
}

export function futureDateForCapacityEdge(): string {
  return dateInDays(30);
}
