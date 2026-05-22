## Spis treści

1. Executive summary
2. Top 10 P0 blockerów
3. Audit coverage
4. Inwentaryzacja repozytorium
5. Reality check przez API
6. Ocena decyzji architektonicznych
7. Taski: Foundation
8. Taski: Backend
9. Taski: Frontend
10. Taski: Product
11. Taski: Ops
12. Tabela wszystkich tasków
13. Roadmapa 16 tygodni
14. Rekomendacje strategiczne
15. Otwarte pytania do product ownera
16. Budżetowy bottom line
17. Założenia, ograniczenia i rzeczy niezweryfikowane

## Executive summary

Kiddosy ma już więcej niż demo: backend zawiera realny model offer/variant/session, inventory, SeatHold, Booking, payments, waitlist, attendance, invoices i worker; frontend ma działający publiczny search/detail/checkout start oraz rozbudowany panel organizatora. Produkt nie jest jednak launch-ready, bo rodzic po płatności nie ma domkniętego lifecycle w UI: `/my-account/bookings` jest statycznym empty state mimo istniejącego API. Największe ryzyko biznesowe to zaufanie: organizator może opublikować ofertę bez realnej weryfikacji, a produkt dotyczy dzieci. Drugie ryzyko to pieniądze: anulacje, refundy, credit/voucher i faktury są rozdzielone na części, ale nie tworzą spójnego procesu po zakupie. Trzecie ryzyko to compliance: dane dzieci i potencjalne dane zdrowotne/specjalne potrzeby są modelowane niespójnie, a backup/restore, DSAR, retention i audit log nie są potwierdzone w repo.

Największe ryzyka biznesowe:

- Rodzic może zapłacić i nie zobaczyć realnej rezerwacji ani statusu po webhooku.
- Marketplace dziecięcy może pokazać publicznie niezweryfikowanego organizatora jako normalną ofertę.
- Spór o anulację/zwrot może być nierozstrzygalny operacyjnie, bo polityka jest snapshotowana, ale nie jest egzekwowana w refund flow.
- Dane dziecka, w tym alergie/specjalne potrzeby, mogą trafić do zwykłych notatek bez prawdziwego procesu dostępu, retencji i audytu.
- Launch w Polsce na Stripe-only checkout jest słaby konwersyjnie i nie rozwiązuje jasno merchant-of-record/payout/fakturowania.

## Top 10 P0 blockerów

1. [F0-FE-001](#f0-fe-001-naprawić-kontrakt-auth-refresh-cookie-i-session-restore) Auth frontend/backend jest rozjechany: backend używa HttpOnly cookie, frontend oczekuje `refresh_token` w JSON i `localStorage`.
2. [F0-FE-002](#f0-fe-002-naprawić-rejestrację-zgody-i-linki-prawne) Rejestracja z frontendu nie wysyła wymaganego `consent_terms`, co runtime potwierdził jako `422`.
3. [F1-FE-003](#f1-fe-003-domknąć-moje-rezerwacje-po-płatności) Parent booking lifecycle urywa się po płatności: konto rodzica nie czyta `/me/bookings`.
4. [F0-OPS-001](#f0-ops-001-usunąć-i-zrotować-sekret-stripe-z-repo) Tracked Bruno env zawiera realnie wyglądający Stripe secret key.
5. [F0-BE-001](#f0-be-001-zablokować-publikację-ofert-bez-weryfikacji-organizatora) Organizator może publikować ofertę bez weryfikacji trust & safety.
6. [F0-BE-002](#f0-be-002-uporządkować-dane-dziecka-i-dane-zdrowotne) Dane zdrowotne/specjalne potrzeby dziecka są zbierane w UI, ale backend nie zapisuje ich w dedykowanym, kontrolowanym polu.
7. [F0-FOUND-001](#f0-found-001-egzekwować-rbac-scope-per-locationresourceinstructor) RBAC ma `location_scope_id`, ale kluczowe dashboard/customer widoki nadal agregują dane po całym `org_id`.
8. [F0-FOUND-002](#f0-found-002-domknąć-invariant-format--inventory--booking-fk) Format wariantu nie jest w pełni związany z dopuszczalnymi FK booking/hold/waitlist.
9. [F0-BE-003](#f0-be-003-wymusić-idempotentny-paymentintent-per-seathold) `PaymentIntent` nie ma twardego unikalnego aktywnego mappingu per `SeatHold`.
10. [F0-OPS-003](#f0-ops-003-wdrożyć-backuprestore-postgresql-i-minio) Repo nie zawiera procedury backup/restore dla DB/MinIO, a system trzyma rezerwacje, płatności, faktury i dane dzieci.

## Audit coverage

**Przejrzane źródła**

- Backend: 320 istotnych plików `Kidback` z kodem, migracjami, testami, Bruno i konfiguracją; pominięto `__pycache__`, `.venv`, lockfile i cache.
- Frontend: 180 istotnych plików `Kidfront`; pominięto `node_modules`, `.next`, `package-lock.json`, publiczne assety binarne.
- Bruno: 124 pliki `.bru` oraz `Kidback/bruno/environments/local.bru`.
- Migracje: 30 plików `Kidback/alembic/versions/*.py`.
- Frontend routes: 40 `page.tsx`.
- Runtime OpenAPI: 108 ścieżek, 121 metod w `/openapi.json`.

**Wykonane checki**

- `CLAUDE.md`, `Kidback/CLAUDE.md`, `Kidfront/CLAUDE.md`: przeczytane.
- Backend runtime: `GET /api/v1/health` zwrócił `{"status":"ok"}` po uruchomieniu API.
- OpenAPI runtime: `/openapi.json` działa, `/api/v1/openapi.json` zwraca `404`.
- Auth smoke: rejestracja z `consent_terms=true` działa i zwraca access token bez refresh tokena w body; refresh działa wyłącznie przez cookie.
- Auth drift smoke: rejestracja bez `consent_terms` zwraca `422`; refresh z JSON body bez cookie zwraca `401`.
- Backend quality: `ruff check .` pass; `mypy .` pass; `pytest -q` pass: 817 passed, 11 warnings.
- Frontend quality: `npx tsc --noEmit` pass; `npm run lint -- --quiet` pass; `vitest run --reporter=dot` pass: 5 files, 29 tests.
- Alembic local DB: `alembic current` pokazał DB na `b1c2d3e4f5g6`, `alembic heads` pokazał `9bc23b432589`; `alembic check` failuje: target database not up to date.

**Nie wykonano**

- Pełny Bruno CLI flow: backend działał po ręcznym uruchomieniu, ale lokalna DB nie była na head i brakowało gotowych seeded danych do pełnego marketplace smoke.
- `next build`, Lighthouse, Playwright: brak Playwright testów/configu dla flow, a build generowałby `.next`.
- Realne płatności Stripe/P24/PayU/Tpay: nie wykonywano transakcji z zewnętrznym providerem.
- Restore backupu: brak backupów/procedury.
- Pełny line-by-line review każdego 3000+ liniowego pliku frontendowego jako osobna notatka; krytyczne ścieżki, API calls i kontrakty zostały przejrzane dowodowo.

## Inwentaryzacja repozytorium

**Drzewo wysokiego poziomu**

```text
KidOS/
  Kidback/
    alembic/versions/       # 30 migracji
    bruno/                  # 124 request/env/folder files
    src/kidback/
      auth users organizations offers variants bookings payments invoices
      attendance waitlist messages analytics dashboard billing worker core db
    tests/                  # 817 testów przechodzących w runtime
    docker-compose.yml      # local Postgres/Redis/MinIO/Stripe CLI
    Makefile pyproject.toml .env.example TODO.md
  Kidfront/
    src/app/                # Next App Router
    src/components/
    src/lib/api/
    src/stores/
    src/types/
    src/mocks/
    package.json next.config.ts vitest.config.ts
```

**Podejrzane pliki**

- `Kidback/bruno/environments/local.bru`: tracked env z realnie wyglądającym Stripe secret key. **CONFIRMED**.
- `Kidfront/src/stores/auth.ts`, `Kidfront/src/lib/api/client.ts`, `Kidfront/src/types/auth.ts`: refresh token drift względem backendu. **CONFIRMED**.
- `Kidfront/src/app/(dashboard)/my-account/bookings/page.tsx`: statyczny empty state, nie używa `/me/bookings`. **CONFIRMED**.
- `Kidfront/src/components/features/add-child-modal.tsx`: alergie/specjalne potrzeby składane do zwykłego `notes`. **CONFIRMED**.
- `Kidfront/src/lib/store/onboarding.ts` i `Kidfront/src/stores/onboarding.ts`: duplikat store onboarding. **CONFIRMED**.
- `Kidfront/src/components/features/hero-section.tsx` i `how-it-works.tsx`: znaleziono tylko wersje lowercase, nie potwierdzono duplikatów `HeroSection.tsx`/`HowItWorks.tsx`. **NOT FOUND**.
- `Kidback/TODO.md`: zawiera istotne stare ryzyka, ale nie jest źródłem prawdy; część braków nadal potwierdzona w kodzie.

**Trasy frontendowe**

- Public/parent: `/`, `/all-activities`, `/offers/[id]`.
- Auth: `/sign-in`, `/sign-up`, `/sign-up/register`, `/sign-up/success`, `/sign-up/verify-code`, `/sign-up/verify-phone`, `/password-reset`, `/password-reset/verify`, `/password-reset/success`, `/accept-invitation`.
- Parent account: `/my-account`, `/my-account/bookings`, `/my-account/children`, `/my-account/favorites`, `/my-account/help`, `/my-account/messages`, `/my-account/payments`, `/my-account/settings`.
- Organizer: `/dashboard`, `/analytics`, `/calendar`, `/customers`, `/finances`, `/infrastructure`, `/offers`, `/offers/[id]/builder`, `/offers/new/*`, `/onboarding`, `/onboarding/setup`, `/onboarding/success`, `/staff`.
- Dev/internal: `/design-system`.
- Prompt routes `/szukaj`, `/oferta/[slug]`, `/koszyk`, `/rezerwacja/[id]`: **NOT FOUND**.

**Endpointy API**

OpenAPI runtime zwróciło 108 ścieżek. Główne grupy:

- Auth: `/api/v1/auth/register`, `login`, `refresh`, `logout`, OTP, reset, invitations, `/auth/me`.
- Users/children: `/api/v1/users/me/profile`, `/api/v1/users/me/children`.
- Organizations: `/api/v1/organizations/*`, locations, resources, team, verification.
- Public catalog: `/api/v1/offers`, `/api/v1/offers/{offer_id}`, `/api/v1/offers/{offer_id}/variants`, `/api/v1/variants/{variant_id}/*`.
- Organizer catalog: `/api/v1/org/offers`, `/org/variants`, `/org/class-sessions`, `/org/session-groups`, `/org/resources/availability`.
- Booking: `/api/v1/seat-holds`, `/api/v1/me/bookings`, `/api/v1/me/enrollments`, `/api/v1/org/bookings`, `/api/v1/org/manual-bookings`, `/api/v1/org/customers`.
- Payments/finance: `/api/v1/payments/config`, `/payments/intent`, `/payments/redeem-voucher`, `/webhooks/stripe`, `/org/refunds`, `/org/finance/*`, `/org/vouchers`.
- Invoices/attendance/waitlist/analytics/dashboard/billing: present.

**Modele DB**

- Auth/users: `User`, `UserSession`, `VerificationCode`, `Profile`, `Child`.
- Organization: `Organization`, `Location`, `Resource`, `OrgMembership`, `OrgInvitation`.
- Catalog: `Offer`, `Variant`, `SessionGroup`, `ClassSession`, `ClassSessionResource`.
- Booking engine: `AvailabilityLock`, `SessionInventory`, `SeatHold`, `Booking`, `Enrollment`, `DomainEvent`.
- Money: `PaymentTransaction`, `WebhookInbox`, `IdempotencyKey`, `Refund`, `LedgerEntry`, `Voucher`, `Dispute`, `Invoice`.
- Ops/product: `Attendance`, `WaitlistEntry`, `Message`, `OfferMarketplaceEvent`, `BillingTransaction`.

**Mapa migracji**

- `4b665a...` auth users/sessions/codes.
- `d1e2f3...` org core.
- `a1b2c3...` profiles/children.
- `f1a2b3...` locations/resources + `cube`/`earthdistance`.
- `g1h2i3...` catalog + `unaccent`.
- `i3j4k5...` booking engine + `btree_gist`, exclusion constraint `AvailabilityLock`.
- `j4k5l6...` payments.
- `k5l6...` waitlist.
- `l6m7...` messages.
- `m7n8...` attendance.
- `n8o9...` invoices.
- `o9p0...`, `p0q1...`, `q1r2...` performance/index/city.
- `3fb6...` added subjects/learning goals; `8f4d...` later dropped them.

**Mapa LEGO bricks**

- `Organization`: istnieje.
- `Location[]`: istnieje.
- `Resource[]`: istnieje, resource może reprezentować salę, instruktora, online room.
- `OrgMembership[]`: istnieje, role i `location_scope_id` istnieją, scope nie jest konsekwentnie egzekwowany.
- `Offer[]`: istnieje, status draft/published/archived.
- `Variant[]`: istnieje, 4 formaty są modelowane.
- `SessionGroup[]`: istnieje dla multi-day.
- `ClassSession[]`: istnieje, M2M resources przez `ClassSessionResource`.
- `SeatHold -> Booking/Enrollment`: istnieje.
- Snapshot `policy_snapshot_json`: istnieje dla `confirm_booking`, nie dla manual booking.

**Mapa frontend-backend contract**

- Public search/detail używa realnych endpointów i 3 live kategorii (`all`, `education->edu`, `sport`, `art`). Hipoteza “live frontend ma 7 kategorii” nie potwierdziła się; 7+ kategorii są w mock/static miejscach. **CONFIRMED / NOT FOUND dla live flow**.
- Auth register/refresh/logout są rozjechane. **CONFIRMED**.
- Invitation accept flow używa nieistniejących endpointów `GET /auth/invitations/{token}` i `POST /auth/invitations/{token}/accept|reject`; backend ma `POST /auth/invitations/lookup|accept|reject`. **CONFIRMED**.
- Parent bookings API istnieje, ale frontend go nie używa. **CONFIRMED**.
- Org finance refund API istnieje, ale frontend finansów jest głównie read-only. **CONFIRMED**.
- Fields `subjects`/`learningGoals` zostały usunięte z backendu migracją; live frontend nie używa ich w kontrakcie publicznym, ale wizard ma pola organizatora mapowane do variant `materials_policy`, `amenities_json`, `supervision_mode`. **CONFIRMED partial drift/history**.

## Reality check przez API

**Bruno**

- Bruno istnieje i pokrywa auth, parent bookings/payments/waitlist/users, organizer org/offers/variants/sessions/finance/invoices/attendance i public catalog.
- Bruno requesty auth testują, że refresh token nie jest w body, czyli Bruno jest zgodne z backendiem i rozjechane z frontendem.
- Bruno env `local.bru` zawiera tracked secret Stripe. To jest blocker, nawet jeśli test key.
- Nie wykonano pełnego `npx @usebruno/cli run . -e local`; powód: lokalna DB nie była na head, a pełny marketplace flow wymaga gotowych danych/test payment.

**OpenAPI**

- Runtime `/openapi.json`: 108 paths, 121 operations.
- `/api/v1/openapi.json`: 404, bo schema jest wystawiona globalnie przez FastAPI.
- OpenAPI potwierdza istnienie parent `/me/bookings`, `/me/enrollments`, booking cancel, organizer refunds i finance endpoints.

**Smoke testy**

- Health: PASS.
- Register parent with `consent_terms=true`: PASS; access token returned; refresh token not in JSON.
- Refresh via cookie: PASS.
- Register without `consent_terms`: PASS as negative check, backend returns `422 Field required`.
- Refresh with JSON body but no cookie: PASS as negative check, backend returns `401 Brak tokenu odświeżania`.
- Full booking/checkout/cancel/refund: NOT CHECKED. Powody: brak gotowego seeded verified offer/payment sandbox path w runtime oraz local DB migration drift.

## Ocena decyzji architektonicznych

### Moduł: Auth & session

**Evidence status**: CONFIRMED

**Stan obecny**  
Backend ma JWT access token, refresh tokeny w `auth_sessions`, rotację, reuse detection, logout/logout-all, OTP z TTL/attempts i reset hasła. Refresh token jest HttpOnly cookie ustawianym w `Kidback/src/kidback/auth/router.py`; frontend nadal typuje i zapisuje `refresh_token` w `localStorage`.

**Model danych vs benchmark**  
Model backendowy jest rozsądny dla MVP jak Calendly/Booksy teams: access krótkotrwały, refresh rotowany, sesje w DB. Frontend robi jednak starszy SPA-style token storage, co psuje bezpieczeństwo i runtime.

**Logika i flow vs benchmark**  
Backend jest bliżej standardu niż frontend. Produktowo największy problem nie jest brak funkcji, tylko rozjazd kontraktu, przez który sesje mogą nie odnawiać się u użytkownika.

**Ocena CTO**  
Nie dokładać OAuth/social login przed naprawą cookie flow. To jest Faza 0 i musi być zamknięte testem frontend/backend.

**Powiązane taski**
- [F0-FE-001]
- [F0-FE-002]
- [F0-FOUND-003]

### Moduł: Bookings, SeatHold i inventory

**Evidence status**: CONFIRMED

**Stan obecny**  
`SessionInventory` i `reserve_inventory()` używają atomowego `UPDATE ... WHERE reserved_count + n <= capacity_max RETURNING`. `SeatHold` ma TTL i worker wygaszający holdy. `AvailabilityLock` ma Postgres exclusion constraint z `TSTZRANGE` i `btree_gist`.

**Model danych vs benchmark**  
To jest dobry kierunek względem Eventbrite/OpenTable: capacity nie jest read-then-write w aplikacji. Brakuje jednak twardego invariant format/FK na poziomie DB i pełnej ścieżki `hold -> paid -> booking visible in account`.

**Logika i flow vs benchmark**  
Backend robi najtrudniejsze części inventory lepiej niż typowe MVP, ale produkt nadal może paść na końcówce: UI po płatności i refund/cancel lifecycle.

**Ocena CTO**  
Nie przepisywać booking engine. Domknąć invariants, idempotency i flow rodzica.

**Powiązane taski**
- [F0-FOUND-002]
- [F0-BE-003]
- [F1-FE-003]
- [F1-BE-004]

### Moduł: Offers, variants, sessions

**Evidence status**: CONFIRMED

**Stan obecny**  
Offer ma draft/published/archived; publish wymaga aktywnego wariantu i przyszłych sesji/inventory oraz billing preflight. 4 formaty wariantów istnieją. Public search filtruje published.

**Model danych vs benchmark**  
LEGO bricks są bliżej MindBody niż prostego event katalogu. Decyzja jest dobra: Offer/Variant/Session rozdzielają produkt, cenę i inventory.

**Logika i flow vs benchmark**  
Brakuje gate trust & safety: marketplace dziecięcy nie może publikować niezweryfikowanego organizatora jako zwykłej oferty.

**Ocena CTO**  
Model zostawić. Publish gate i statusy w UI zrobić przed rozbudową kategorii i SEO.

**Powiązane taski**
- [F0-BE-001]
- [F1-FE-008]
- [F2-FE-010]

### Moduł: Payments, refunds, ledger

**Evidence status**: CONFIRMED

**Stan obecny**  
Backend ma Stripe PaymentIntent, webhook inbox, signature verification, ledger, refunds, vouchers i disputes. Nie znaleziono P24/PayU/Tpay/BLIK poza Stripe BLIK support w potencjalnej konfiguracji Stripe. PaymentIntent nie ma twardego unikalnego aktywnego mappingu per hold.

**Model danych vs benchmark**  
Ledger/refund/voucher to dobry fundament. Brakuje decyzji merchant-of-record/payout i polskiego checkoutu. Stripe-only jest ok do testów, słabe do polskiego soft launchu.

**Logika i flow vs benchmark**  
Refund API istnieje, ale nie egzekwuje snapshot policy automatycznie. Voucher refund ma niejasny lifecycle.

**Ocena CTO**  
Nie budować multi-provider abstrakcji korporacyjnej. Wybrać jeden polski provider albo Stripe z P24/BLIK świadomie, zrobić provider interface i webhook idempotency test.

**Powiązane taski**
- [F0-BE-003]
- [F1-BE-004]
- [F1-BE-007]
- [F1-PROD-001]

### Moduł: Trust & safety

**Evidence status**: CONFIRMED

**Stan obecny**  
Organization ma `verification_status`, NIP i dane payout/invoice, a frontend onboarding symuluje GUS po NIP. Backend submit ustawia verification pending, ale publish nie wymaga verified.

**Model danych vs benchmark**  
Outschool/Sawyer/Booksy dla dzieci wymagają widocznego procesu weryfikacji. Obecny model ma miejsce na status, ale nie wymusza go tam, gdzie ma znaczenie.

**Logika i flow vs benchmark**  
Rodzic nie dostaje wiarygodnego sygnału, czy organizator jest zweryfikowany. Organizer może zbudować ofertę przed realną weryfikacją.

**Ocena CTO**  
W closed beta można ręcznie akceptować organizatorów, ale system musi to egzekwować.

**Powiązane taski**
- [F0-BE-001]
- [F1-PROD-002]

### Moduł: Child data, attendance, CRM

**Evidence status**: CONFIRMED

**Stan obecny**  
Child ma `notes`, consent flags i `health_notes_encrypted`, ale frontend zapisuje alergie/specjalne potrzeby do `notes`, a attendance czyta `health_notes_encrypted`. Customer endpoint zwraca `last_name` i DOB bez takiej samej consent filtering jak attendance.

**Model danych vs benchmark**  
Booksy Pro/MindBody pokazują organizatorowi dane operacyjne, ale produkt dziecięcy wymaga minimalizacji. Obecny CRM miesza wygodę organizatora z nadmiarem PII.

**Logika i flow vs benchmark**  
Flow zbiera dane potencjalnie szczególne, ale nie ma jasnego consent, retention i audit trail na odczyt.

**Ocena CTO**  
To jest launch blocker prawno-zaufaniowy. Nie wystarczy zmienić copy w UI.

**Powiązane taski**
- [F0-BE-002]
- [F1-PROD-003]
- [F0-OPS-004]

### Moduł: Communication

**Evidence status**: CONFIRMED

**Stan obecny**  
Messages module ma queue i 3 template types: booking confirmed, booking cancelled, waitlist offered. Brak messages routera i parent messages UI jest statyczne.

**Model danych vs benchmark**  
Sawyer/Booksy mają transactional messages i broadcast do uczestników. MVP nie musi mieć pełnego inboxa, ale musi mieć confirmation, cancellation, refund, reminder i organizer notification.

**Logika i flow vs benchmark**  
DomainEvent worker przetwarza część booking/waitlist events, ale nie pełne payment/refund/session events.

**Ocena CTO**  
Zrobić transakcyjne maile i prosty broadcast później. Nie budować czatu 1:1 przed launch.

**Powiązane taski**
- [F1-PROD-004]
- [F1-BE-006]

### Moduł: Analytics/statystyki

**Evidence status**: CONFIRMED

**Stan obecny**  
Istnieje `OfferMarketplaceEvent` z 6 typami eventów oraz organizer analytics/dashboard liczone on-demand z bookingów, ledger i marketplace events.

**Model danych vs benchmark**  
Na MVP wystarczy SQL + Recharts. Brakuje definicji metryk i eventów finansowych/operacyjnych: search, payment captured, refund issued, attendance marked, message sent.

**Logika i flow vs benchmark**  
Metryki są bardziej vanity/catalog niż pełne marketplace ops. Anulacje/refundy nie są wystarczająco powiązane z definicją revenue.

**Ocena CTO**  
Nie kupować product analytics. Dodać event taxonomy i definicje metryk, a dopiero po ruchu myśleć o agregatach.

**Powiązane taski**
- [F2-BE-009]

### Moduł: Storage/media

**Evidence status**: CONFIRMED

**Stan obecny**  
MinIO/S3-compatible storage, presigned PUT, public bucket policy dla `organizations/*/logo.*` i `offers/*/*`, invoices przez signed GET. Front buduje URLs przez `NEXT_PUBLIC_STORAGE_URL` albo `http://localhost:9000/kidback`; `next.config.ts` ma localhost remote pattern.

**Model danych vs benchmark**  
MinIO jest budżetowo sensowne. Brakuje jasnego public/private separation, lifecycle, backupu i CDN/prod host.

**Logika i flow vs benchmark**  
Publiczne zdjęcia ofert są OK publicznie; dokumenty weryfikacyjne/faktury/dane dzieci nie mogą trafić do tego samego publicznego modelu dostępu.

**Ocena CTO**  
Cloudflare/Bunny CDN to późny polish. Faza 0/1 to separacja bucket/prefix policy i backup.

**Powiązane taski**
- [F0-FOUND-004]
- [F0-OPS-003]

### Moduł: DevOps/quality

**Evidence status**: CONFIRMED

**Stan obecny**  
Lokalne skrypty quality działają, ale brak `.github/workflows`, brak Dockerfile app/worker, brak deploy/runbook/backup/monitoring. Testy przechodzą lokalnie.

**Model danych vs benchmark**  
Przy 1k DAU wystarczy VPS/Docker Compose/managed DNS/CDN, nie k8s. Brakuje jednak minimum operacyjnego, które chroni płatności i dane dzieci.

**Logika i flow vs benchmark**  
Brak CI i backupów oznacza, że obecne testy nie blokują merge/deploy.

**Ocena CTO**  
To nie jest miejsce na drogie SaaS. GitHub Actions/Gitea Actions, pg_dump, MinIO backup, Grafana Cloud free/self-host logs wystarczą na start.

**Powiązane taski**
- [F0-OPS-001]
- [F0-OPS-002]
- [F0-OPS-003]
- [F1-OPS-005]

## Taski: Foundation

### [F0-FOUND-001] Egzekwować RBAC scope per location/resource/instructor

**Stream**: foundation  
**Phase**: 0  
**Priority**: P0  
**Type**: security  
**Effort**: L (1 tydz.)  
**Evidence status**: CONFIRMED  
**Dependencies**: brak

**Problem / Kontekst**  
System ma `OrgMembership.location_scope_id` i role `INSTRUCTOR`/`LOCATION_MANAGER`, ale część agregatów dashboard/customer jest nadal liczona po całym `org_id`. W marketplace dziecięcym instruktor albo manager lokalizacji nie może widzieć uczestników, rezerwacji i danych dzieci spoza swojego zakresu.

**Dowody z audytu**
- `Kidback/src/kidback/organizations/rbac.py`
- `Kidback/src/kidback/organizations/deps.py`
- `Kidback/src/kidback/dashboard/service.py`
- `Kidback/src/kidback/bookings/service.py`

**Acceptance criteria**
- [ ] Każdy endpoint organizer/instructor ma test cross-scope dla `INSTRUCTOR` i `LOCATION_MANAGER`.
- [ ] Dashboard recent bookings/waitlist/customers filtrują dane zgodnie z membership scope.
- [ ] Próba odczytu sesji/rezerwacji/uczestnika spoza scope zwraca `403` albo `404`.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/organizations/rbac.py`
- `Kidback/src/kidback/dashboard/service.py`
- `Kidback/src/kidback/bookings/router.py`
- `Kidback/tests/`

**Notes / risks**  
To jest P0, bo dotyczy danych dzieci i tenant isolation wewnątrz organizacji.

### [F0-FOUND-002] Domknąć invariant format ↔ inventory ↔ booking FK

**Stream**: foundation  
**Phase**: 0  
**Priority**: P0  
**Type**: bug  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: brak

**Problem / Kontekst**  
`validate_format_fk()` wymaga brakujących FK dla części formatów, ale nie blokuje wszystkich niepoprawnych nadmiarowych referencji. DB check pilnuje tylko, żeby `class_session_id` i `session_group_id` nie były oba ustawione, ale nie wiąże tego z formatem wariantu.

**Dowody z audytu**
- `Kidback/src/kidback/bookings/utils.py`
- `Kidback/src/kidback/bookings/models.py`
- `Kidback/alembic/versions/i3j4k5l6m7n8_add_booking_engine.py`
- `Kidback/src/kidback/waitlist/service.py`

**Acceptance criteria**
- [ ] `recurring_class` odrzuca `class_session_id` i `session_group_id`.
- [ ] `one_time_event` i `appointment_slots` wymagają dokładnie `class_session_id`.
- [ ] `multi_day_event` wymaga dokładnie `session_group_id`.
- [ ] Invariant jest pokryty testami service/router i constraintem albo innym twardym DB guardem.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/bookings/utils.py`
- `Kidback/src/kidback/bookings/schemas.py`
- `Kidback/src/kidback/bookings/models.py`
- `Kidback/src/kidback/waitlist/service.py`
- `Kidback/alembic/versions/`

**Notes / risks**  
Bez tego można zapisać booking/hold z referencją, której UI i analytics nie interpretują jednoznacznie.

### [F0-FOUND-003] Ustalić jeden kontrakt API i generować/egzekwować drift

**Stream**: foundation  
**Phase**: 0  
**Priority**: P1  
**Type**: infra  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F0-FE-001]

**Problem / Kontekst**  
Bruno jest zgodne z backend cookie refresh, ale frontend typy i API client nie są. Invitation endpoints też są rozjechane. Bez kontraktu drift będzie wracał przy każdym module.

**Dowody z audytu**
- `Kidfront/src/types/auth.ts`
- `Kidfront/src/lib/api/auth.ts`
- `Kidback/src/kidback/auth/router.py`
- Runtime `/openapi.json`
- `Kidback/bruno/01_parent/auth/*.bru`

**Acceptance criteria**
- [ ] OpenAPI jest artefaktem CI i porównywany z frontend API client albo generowanymi typami.
- [ ] Bruno critical flow działa w CI/staging albo ma jawny replacement testami API.
- [ ] Drift auth/invitation/booking endpointów ma test regresji.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/api/router.py`
- `Kidfront/src/lib/api/`
- `Kidfront/src/types/`
- `Kidback/bruno/`

**Notes / risks**  
Nie trzeba od razu migrować całego frontu na pełny generated client, ale auth/booking/payments muszą mieć kontrakt.

### [F0-FOUND-004] Rozdzielić publiczne media od prywatnych dokumentów storage

**Stream**: foundation  
**Phase**: 0  
**Priority**: P1  
**Type**: security  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F0-OPS-003]

**Problem / Kontekst**  
Storage ustawia public read policy dla logo i ofert, a invoice download używa signed GET. Brakuje jasno opisanej separacji bucketów/prefixów dla publicznych zdjęć, faktur, dokumentów weryfikacyjnych i przyszłych danych dziecka.

**Dowody z audytu**
- `Kidback/src/kidback/core/storage.py`
- `Kidback/src/kidback/invoices/service.py`
- `Kidfront/src/lib/storage.ts`
- `Kidfront/next.config.ts`

**Acceptance criteria**
- [ ] Publiczne offer/logo media mają odrębny bucket albo prefix policy od invoices/documents.
- [ ] Prywatne pliki są dostępne tylko przez signed GET z TTL i auditowalnym endpointem.
- [ ] Front nie używa bezpośredniego MinIO URL w produkcyjnym buildzie bez świadomej konfiguracji.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/core/storage.py`
- `Kidback/src/kidback/invoices/service.py`
- `Kidfront/src/lib/storage.ts`
- `Kidfront/next.config.ts`

**Notes / risks**  
CDN można dodać później. Separacja public/private jest wcześniejsza niż CDN.

### [F0-FOUND-005] Dodać audit log dla wrażliwych akcji

**Stream**: foundation  
**Phase**: 0  
**Priority**: P1  
**Type**: compliance  
**Effort**: L (1 tydz.)  
**Evidence status**: NOT FOUND  
**Dependencies**: [F0-FOUND-001], [F0-BE-002]

**Problem / Kontekst**  
Repo nie zawiera audit log modelu dla odczytów danych zdrowotnych dziecka, zmian ról, manual refundów, publikacji ofert ani weryfikacji organizatora. Przy danych dzieci i pieniądzach to będzie potrzebne przed soft launch.

**Dowody z audytu**
- `Kidback/src/kidback/users/models.py`
- `Kidback/src/kidback/attendance/service.py`
- `Kidback/src/kidback/payments/service.py`
- `Kidback/TODO.md`

**Acceptance criteria**
- [ ] Istnieje append-only audit table z actor/action/target/org_id/request_id/timestamp.
- [ ] Odczyt health/special-needs data, role change, refund, verification decision i publish są logowane.
- [ ] Audit log nie zapisuje nadmiarowych danych osobowych w payload.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/core/`
- `Kidback/src/kidback/users/`
- `Kidback/src/kidback/organizations/`
- `Kidback/src/kidback/payments/`
- `Kidback/alembic/versions/`

**Notes / risks**  
To ma być własna tabela Postgres, nie drogi compliance SaaS.

### [F0-FOUND-006] Uczynić migracje źródłem prawdy dla fresh DB

**Stream**: foundation  
**Phase**: 0  
**Priority**: P1  
**Type**: infra  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F0-OPS-002]

**Problem / Kontekst**  
Runtime lokalny pokazał DB nie na head (`current` różny od `heads`) i `alembic check` failuje. Test suite przechodzi, ale testy używają testowej DB/fixtures, więc nie potwierdzają świeżej migracji produkcyjnej.

**Dowody z audytu**
- `Kidback/alembic/versions/*.py`
- Runtime `alembic current`, `alembic heads`, `alembic check`
- `Kidback/tests/conftest.py`

**Acceptance criteria**
- [ ] CI tworzy świeży Postgres i wykonuje `alembic upgrade head`.
- [ ] `alembic check` przechodzi na aktualnej DB.
- [ ] Dokumentacja lokalna mówi, jak wykryć i naprawić DB behind head.

**Pliki / miejsca w repo**
- `Kidback/alembic/`
- `Kidback/Makefile`
- `.github/workflows/` albo odpowiednik Gitea Actions

**Notes / risks**  
Bez tego migracja może wysypać launch mimo zielonych testów service layer.

## Taski: Backend

### [F0-BE-001] Zablokować publikację ofert bez weryfikacji organizatora

**Stream**: backend  
**Phase**: 0  
**Priority**: P0  
**Type**: security  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: brak

**Problem / Kontekst**  
`publish_offer` sprawdza kompletność i billing, ale nie wymaga `Organization.verification_status == VERIFIED`. Dla marketplace zajęć dziecięcych to psuje trust & safety: niezweryfikowany podmiot może wejść do publicznego katalogu.

**Dowody z audytu**
- `Kidback/src/kidback/offers/service.py`
- `Kidback/src/kidback/organizations/models.py`
- `Kidfront/src/app/(organizer)/onboarding/setup/page.tsx`

**Acceptance criteria**
- [ ] Publish odrzuca niezweryfikowaną organizację albo wymaga jawnego `beta_override` admin/internal.
- [ ] Public offer response pokazuje status weryfikacji tylko wtedy, gdy jest prawdziwy.
- [ ] Testy publish obejmują `pending`, `rejected`, `verified`.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/offers/service.py`
- `Kidback/src/kidback/offers/router.py`
- `Kidback/src/kidback/organizations/models.py`
- `Kidback/tests/test_offers_service.py`

**Notes / risks**  
Closed beta może mieć ręczną akceptację, ale nadal musi być wymuszona przez system.

### [F0-BE-002] Uporządkować dane dziecka i dane zdrowotne

**Stream**: backend  
**Phase**: 0  
**Priority**: P0  
**Type**: compliance  
**Effort**: L (1 tydz.)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F0-FOUND-005]

**Problem / Kontekst**  
Frontend zbiera alergie/specjalne potrzeby i składa je do `notes`, a backend ma oddzielne `health_notes_encrypted`, którego create/update child nie ustawia. To miesza zwykłe dane dziecka z potencjalnie szczególnymi kategoriami danych.

**Dowody z audytu**
- `Kidfront/src/components/features/add-child-modal.tsx`
- `Kidback/src/kidback/users/models.py`
- `Kidback/src/kidback/users/service.py`
- `Kidback/src/kidback/attendance/service.py`

**Acceptance criteria**
- [ ] Zwykłe notatki, dane zdrowotne i specjalne potrzeby są rozdzielone w schematach i UI.
- [ ] Health/special-needs data są zapisywane tylko przy jawnej zgodzie i widoczne tylko przy realnej potrzebie zajęć.
- [ ] Odczyt w attendance/customer jest minimalizowany i testowany.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/users/models.py`
- `Kidback/src/kidback/users/schemas.py`
- `Kidback/src/kidback/users/service.py`
- `Kidback/src/kidback/attendance/service.py`
- `Kidfront/src/components/features/add-child-modal.tsx`

**Notes / risks**  
Nie zakładać, że każda dana dziecka jest art. 9 RODO. Alergie, zdrowie, niepełnosprawność i specjalne potrzeby traktować jako podwyższone ryzyko.

### [F0-BE-003] Wymusić idempotentny PaymentIntent per SeatHold

**Stream**: backend  
**Phase**: 0  
**Priority**: P0  
**Type**: bug  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: brak

**Problem / Kontekst**  
`create_payment_intent()` obsługuje opcjonalny Idempotency-Key, ale nie wymusza unikalnej aktywnej transakcji per `SeatHold`. Double-click albo retry bez headera może utworzyć więcej niż jeden pending PaymentIntent dla tego samego holda.

**Dowody z audytu**
- `Kidback/src/kidback/payments/service.py`
- `Kidback/src/kidback/payments/models.py`
- `Kidback/src/kidback/payments/deps.py`
- `Kidfront/src/components/features/offer-detail/booking-checkout-card.tsx`

**Acceptance criteria**
- [ ] Dla jednego aktywnego `SeatHold` istnieje najwyżej jedna aktywna/pending płatność.
- [ ] Retry z tym samym holdem zwraca istniejący client secret albo kontrolowany `409`.
- [ ] Test concurrency/double request potwierdza brak podwójnej transakcji.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/payments/service.py`
- `Kidback/src/kidback/payments/repo.py`
- `Kidback/src/kidback/payments/models.py`
- `Kidback/alembic/versions/`
- `Kidback/tests/test_payments_service.py`

**Notes / risks**  
To jest P0, bo dotyczy pieniędzy i ghost bookingów.

### [F1-BE-004] Egzekwować anulacje i refundy ze snapshotu polityki

**Stream**: backend  
**Phase**: 1  
**Priority**: P0  
**Type**: feature  
**Effort**: L (1 tydz.)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F0-FOUND-002]

**Problem / Kontekst**  
`Booking.policy_snapshot_json` istnieje dla bookingów z holda, ale anulowanie rodzica tylko zmienia status i zwalnia inventory. Refund API przyjmuje ręczną kwotę/typ i nie wylicza entitlement ze snapshotu.

**Dowody z audytu**
- `Kidback/src/kidback/bookings/service.py`
- `Kidback/src/kidback/payments/service.py`
- `Kidback/src/kidback/bookings/models.py`
- `Kidback/tests/test_bookings_service.py`

**Acceptance criteria**
- [ ] Cancel parent/org/session liczy refund/credit/no-refund ze snapshotu polityki.
- [ ] Manual override wymaga roli i zapisuje audit log.
- [ ] Partial refund, voucher/credit i no-refund są widoczne w ledger/refund statusach.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/bookings/service.py`
- `Kidback/src/kidback/payments/service.py`
- `Kidback/src/kidback/payments/models.py`
- `Kidback/tests/`

**Notes / risks**  
Wymaga decyzji PO o bazowej polityce anulowania MVP.

### [F1-BE-005] Domknąć kaskadowe anulowanie sesji

**Stream**: backend  
**Phase**: 1  
**Priority**: P1  
**Type**: feature  
**Effort**: L (1 tydz.)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F1-BE-004]

**Problem / Kontekst**  
`cancel_session()` zwalnia locki, holdy i booking inventory oraz emituje booking events, ale nie inicjuje refund/credit według polityki i nie ma osobnego `session.cancelled` eventu. Organizator odwołujący zajęcia powinien uruchomić spójny proces finansowy i komunikacyjny.

**Dowody z audytu**
- `Kidback/src/kidback/variants/service.py`
- `Kidback/src/kidback/bookings/models.py`
- `Kidback/src/kidback/worker/jobs/domain_events.py`

**Acceptance criteria**
- [ ] Session cancel tworzy jasny event domenowy i komunikację do dotkniętych rodziców.
- [ ] Dotknięte bookingi/enrollmenty mają przewidywalny status i refund/credit path.
- [ ] Edge case płatności po wygaśnięciu holda i anulowanej sesji ma test.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/variants/service.py`
- `Kidback/src/kidback/bookings/service.py`
- `Kidback/src/kidback/worker/jobs/domain_events.py`

**Notes / risks**  
Nie rozwiązywać pełnego reschedule UI w tym tasku; najpierw spójny cancel.

### [F1-BE-006] Naprawić DomainEvent i webhook retry lifecycle

**Stream**: backend  
**Phase**: 1  
**Priority**: P1  
**Type**: bug  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F0-BE-003]

**Problem / Kontekst**  
Worker pobiera głównie pending events, a część fail path ustawia `FAILED`. To utrudnia realne retry i DLQ semantics. DomainEvent processor obsługuje tylko część eventów wymaganych dla marketplace.

**Dowody z audytu**
- `Kidback/src/kidback/bookings/repo.py`
- `Kidback/src/kidback/payments/repo.py`
- `Kidback/src/kidback/worker/jobs/domain_events.py`
- `Kidback/src/kidback/worker/jobs/webhooks.py`

**Acceptance criteria**
- [ ] Webhook i DomainEvent mają jasne stany retryable/dead.
- [ ] Worker requeue działa dla retryable failures i nie mieli eventu w nieskończoność.
- [ ] Obsłużone są minimum `booking.confirmed`, `booking.cancelled`, `payment.captured`, `refund.issued`, `session.cancelled`.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/bookings/repo.py`
- `Kidback/src/kidback/payments/repo.py`
- `Kidback/src/kidback/worker/jobs/`
- `Kidback/tests/test_worker_domain_events.py`
- `Kidback/tests/test_worker_webhooks.py`

**Notes / risks**  
DLQ może być zwykłym statusem `dead` i dashboard/logiem, nie osobnym systemem.

### [F1-BE-007] Naprawić voucher refund lifecycle

**Stream**: backend  
**Phase**: 1  
**Priority**: P1  
**Type**: bug  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F1-BE-004]

**Problem / Kontekst**  
Voucher refund tworzy voucher i refund record, ale finalny status/lifecycle jest niejasny względem cash refund i webhooku `charge.refunded`. Księgowo i UX potrzebują jednoznacznego statusu.

**Dowody z audytu**
- `Kidback/src/kidback/payments/service.py`
- `Kidback/src/kidback/payments/models.py`
- `Kidback/src/kidback/payments/router.py`

**Acceptance criteria**
- [ ] Voucher/credit refund przechodzi do finalnego statusu bez czekania na Stripe webhook.
- [ ] Ledger odróżnia cash refund, voucher issue i voucher redeem.
- [ ] UI/API zwraca rodzicowi i organizatorowi jasny status.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/payments/service.py`
- `Kidback/src/kidback/payments/models.py`
- `Kidback/tests/test_payments_service.py`

**Notes / risks**  
Credit balance może być prostym voucherem na MVP, ale status nie może być mylący.

### [F1-BE-008] Wdrożyć albo ukryć recurring billing

**Stream**: backend  
**Phase**: 1  
**Priority**: P1  
**Type**: feature  
**Effort**: L (1 tydz.)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F1-PROD-001]

**Problem / Kontekst**  
`Enrollment` ma `next_billing_at` i warianty recurring/subscription-like, ale nie znaleziono joba generującego kolejne płatności. UI pokazuje monthly/semester billing, co może obiecać coś, czego system nie rozlicza.

**Dowody z audytu**
- `Kidback/src/kidback/bookings/models.py`
- `Kidback/src/kidback/bookings/service.py`
- `Kidback/src/kidback/worker/main.py`
- `Kidfront/src/components/features/offer-detail/booking-checkout-card.tsx`

**Acceptance criteria**
- [ ] Recurring billing jest jawnie wyłączony/ukryty albo ma job odnowień.
- [ ] Enrollment billing ma test payment success/failure/cancel.
- [ ] Copy w UI nie obiecuje miesięcznych płatności bez backend supportu.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/bookings/service.py`
- `Kidback/src/kidback/worker/`
- `Kidfront/src/types/variant.ts`
- `Kidfront/src/components/features/offer-detail/booking-checkout-card.tsx`

**Notes / risks**  
Na MVP bezpieczniej ukryć recurring niż robić niedokończone subskrypcje.

### [F1-BE-009] Naprawić `session_group_deleted` release reason

**Stream**: backend  
**Phase**: 1  
**Priority**: P1  
**Type**: bug  
**Effort**: S (≤1d)  
**Evidence status**: CONFIRMED  
**Dependencies**: brak

**Problem / Kontekst**  
`delete_session_group()` używa release reason `session_group_deleted`, którego nie dopuszcza constraint `AvailabilityLock.released_reason`. Usuwanie group z lockami może wysypać transakcję.

**Dowody z audytu**
- `Kidback/src/kidback/variants/service.py`
- `Kidback/src/kidback/bookings/models.py`
- `Kidback/alembic/versions/i3j4k5l6m7n8_add_booking_engine.py`

**Acceptance criteria**
- [ ] Delete session group z aktywnymi lockami przechodzi albo jest kontrolowanie blokowany.
- [ ] Constraint i kod mają te same allowed reasons.
- [ ] Test regresji obejmuje session group z resource lock.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/variants/service.py`
- `Kidback/src/kidback/bookings/models.py`
- `Kidback/alembic/versions/`
- `Kidback/tests/test_variants_service.py`

**Notes / risks**  
Mały bug, ale dotyka kalendarza organizatora.

### [F1-BE-010] Uzupełnić model faktur/VAT/zwrotów pod PL MVP

**Stream**: backend  
**Phase**: 1  
**Priority**: P1  
**Type**: compliance  
**Effort**: L (1 tydz.)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F1-PROD-001]

**Problem / Kontekst**  
Invoice model i PDF są minimalne: numer, org, booking, data. Brakuje NIP nabywcy, netto/VAT/brutto, stawek VAT, korekt/zwrotów i jednoznacznej roli sprzedawcy.

**Dowody z audytu**
- `Kidback/src/kidback/invoices/models.py`
- `Kidback/src/kidback/invoices/service.py`
- `Kidback/src/kidback/payments/models.py`

**Acceptance criteria**
- [ ] Model faktury przechowuje sprzedawcę/nabywcę, NIP jeśli dotyczy, netto/VAT/brutto, walutę i numerację.
- [ ] Refund/korekta ma miejsce w modelu lub jawny backlog potwierdzony przez księgowość.
- [ ] Kwestie fiskalizacji/JPK/KSeF są oznaczone decyzją księgowej, nie zgadywane w kodzie.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/invoices/`
- `Kidback/src/kidback/payments/`
- `Kidback/alembic/versions/`

**Notes / risks**  
To jest task technicznego miejsca na księgowość, nie interpretacja podatkowa.

### [F2-BE-011] Uporządkować analytics/event taxonomy i metryki finansowe

**Stream**: backend  
**Phase**: 2  
**Priority**: P1  
**Type**: feature  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F1-BE-004]

**Problem / Kontekst**  
`OfferMarketplaceEvent` ma 6 typów i analytics liczy część metryk on-demand. Brakuje eventów operacyjnych i finansowych, które są potrzebne do dashboardu organizatora i audytu marketplace.

**Dowody z audytu**
- `Kidback/src/kidback/analytics/models.py`
- `Kidback/src/kidback/analytics/service.py`
- `Kidfront/src/app/(organizer)/analytics/page.tsx`

**Acceptance criteria**
- [ ] Zdefiniowane są eventy: search performed, seat hold created/expired, payment captured, refund issued, attendance marked, message sent.
- [ ] Metryki revenue jasno odróżniają gross/net/refunds/vouchers.
- [ ] Event payload minimalizuje PII dzieci.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/analytics/`
- `Kidback/src/kidback/payments/`
- `Kidback/src/kidback/attendance/`
- `Kidback/alembic/versions/`

**Notes / risks**  
Nie kupować narzędzia product analytics przed ustaleniem własnej taksonomii.

## Taski: Frontend

### [F0-FE-001] Naprawić kontrakt auth refresh cookie i session restore

**Stream**: frontend  
**Phase**: 0  
**Priority**: P0  
**Type**: bug  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: brak

**Problem / Kontekst**  
Backend zwraca refresh token tylko w HttpOnly cookie, ale frontend oczekuje `tokens.refresh_token`, zapisuje go w `localStorage` i wysyła w body. To psuje restore session i cofa security model backendu.

**Dowody z audytu**
- `Kidfront/src/types/auth.ts`
- `Kidfront/src/stores/auth.ts`
- `Kidfront/src/lib/api/client.ts`
- `Kidback/src/kidback/auth/router.py`
- Runtime refresh cookie smoke

**Acceptance criteria**
- [ ] Frontend nie zapisuje refresh tokena w `localStorage`.
- [ ] Axios/fetch używa cookies (`withCredentials`) zgodnie z CORS/cookie policy.
- [ ] 401 retry działa przez backend cookie refresh i ma test.
- [ ] `TokenResponse` TS odpowiada Pydantic: bez `refresh_token`.

**Pliki / miejsca w repo**
- `Kidfront/src/lib/api/client.ts`
- `Kidfront/src/stores/auth.ts`
- `Kidfront/src/types/auth.ts`
- `Kidback/src/kidback/auth/schemas.py`

**Notes / risks**  
Nie dokładać social login przed naprawą podstawowego session flow.

### [F0-FE-002] Naprawić rejestrację, zgody i linki prawne

**Stream**: frontend  
**Phase**: 0  
**Priority**: P0  
**Type**: bug  
**Effort**: S (≤1d)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F0-FE-001]

**Problem / Kontekst**  
Frontend waliduje akceptację regulaminu, ale nie wysyła `consent_terms` do backendu. Runtime potwierdził `422 Field required`. Linki do regulaminu i polityki prywatności są `#`.

**Dowody z audytu**
- `Kidfront/src/app/(auth)/sign-up/register/page.tsx`
- `Kidfront/src/types/auth.ts`
- `Kidback/src/kidback/auth/schemas.py`
- Runtime negative register smoke

**Acceptance criteria**
- [ ] Register request zawiera `consent_terms` i `consent_marketing`.
- [ ] Field errors `422` są pokazywane po polsku przy odpowiednich polach.
- [ ] Linki kierują do realnych stron regulaminu i polityki prywatności albo feature jest zablokowany do czasu ich dodania.

**Pliki / miejsca w repo**
- `Kidfront/src/app/(auth)/sign-up/register/page.tsx`
- `Kidfront/src/types/auth.ts`
- `Kidfront/src/lib/api/auth.ts`

**Notes / risks**  
Legal pages mają osobny task, ale rejestracja nie może wysyłać niepełnego payloadu.

### [F1-FE-003] Domknąć Moje rezerwacje po płatności

**Stream**: frontend  
**Phase**: 1  
**Priority**: P0  
**Type**: feature  
**Effort**: L (1 tydz.)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F0-FE-001], [F1-BE-004]

**Problem / Kontekst**  
Checkout tworzy hold i PaymentIntent, ale po sukcesie UI pokazuje lokalny komunikat, a `/my-account/bookings` jest statycznym empty state. Rodzic może zapłacić i nie mieć potwierdzonego widoku rezerwacji.

**Dowody z audytu**
- `Kidfront/src/components/features/offer-detail/booking-checkout-card.tsx`
- `Kidfront/src/app/(dashboard)/my-account/bookings/page.tsx`
- `Kidfront/src/lib/api/bookings.ts`
- `Kidback/src/kidback/bookings/router.py`

**Acceptance criteria**
- [ ] `/my-account/bookings` pobiera `/me/bookings` i `/me/enrollments`.
- [ ] UI pokazuje pending/confirmed/cancelled/refunded states oraz pusty stan tylko przy realnym braku danych.
- [ ] Rodzic ma booking detail i cancel action z obsługą 401/403/409.
- [ ] Po płatności użytkownik trafia do statusu, który uwzględnia opóźniony webhook.

**Pliki / miejsca w repo**
- `Kidfront/src/app/(dashboard)/my-account/bookings/page.tsx`
- `Kidfront/src/lib/api/bookings.ts`
- `Kidfront/src/types/booking.ts`
- `Kidfront/src/components/features/offer-detail/booking-checkout-card.tsx`

**Notes / risks**  
To jest core promise marketplace. Bez tego soft launch nie ma sensu.

### [F1-FE-004] Dokończyć payment confirmation UX

**Stream**: frontend  
**Phase**: 1  
**Priority**: P1  
**Type**: feature  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F1-FE-003]

**Problem / Kontekst**  
Po `stripe.confirmPayment` sukces jest lokalny: “potwierdzenie pojawi się po webhooku”. Brakuje status page/return handling i jasnej obsługi failure/cancel/expired hold.

**Dowody z audytu**
- `Kidfront/src/components/features/offer-detail/booking-checkout-card.tsx`
- `Kidfront/src/lib/api/payments.ts`
- `Kidback/src/kidback/worker/jobs/webhooks.py`

**Acceptance criteria**
- [ ] Return URL prowadzi do strony statusu płatności/rezerwacji.
- [ ] UI obsługuje pending webhook, failed payment, expired hold auto-refund.
- [ ] Copy informuje, co użytkownik ma zrobić po płatności.

**Pliki / miejsca w repo**
- `Kidfront/src/components/features/offer-detail/booking-checkout-card.tsx`
- `Kidfront/src/app/(dashboard)/my-account/bookings/`
- `Kidfront/src/lib/api/payments.ts`

**Notes / risks**  
Nie musi być osobny koszyk; ważny jest status po zakupie.

### [F0-FE-005] Dodać role-aware route guards

**Stream**: frontend  
**Phase**: 0  
**Priority**: P1  
**Type**: security  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F0-FE-001]

**Problem / Kontekst**  
Middleware sprawdza tylko JS cookie `kiddosy_logged_in`, a layouty parent/organizer nie egzekwują roli. Parent może trafić do organizer routes client-side i odwrotnie, dopóki backend nie odrzuci requestów.

**Dowody z audytu**
- `Kidfront/src/middleware.ts`
- `Kidfront/src/app/(organizer)/layout.tsx`
- `Kidfront/src/app/(dashboard)/layout.tsx`
- `Kidfront/src/hooks/use-auth.ts`

**Acceptance criteria**
- [ ] Organizer routes wymagają `user.role === organizer`.
- [ ] Parent account routes wymagają `user.role === parent`.
- [ ] Unauthorized role ma jasny redirect/403 UI bez renderowania prywatnej nawigacji.

**Pliki / miejsca w repo**
- `Kidfront/src/middleware.ts`
- `Kidfront/src/app/(organizer)/layout.tsx`
- `Kidfront/src/app/(dashboard)/layout.tsx`
- `Kidfront/src/stores/auth.ts`

**Notes / risks**  
Backend security nadal jest źródłem prawdy; frontend guard chroni UX i accidental exposure.

### [F0-FE-006] Poprawić consent UI dla danych dziecka

**Stream**: frontend  
**Phase**: 0  
**Priority**: P1  
**Type**: compliance  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F0-BE-002]

**Problem / Kontekst**  
Modal dziecka automatycznie ustawia `consent_data_processing: true`, a `consent_health_data` wynika z toggle alergii/specjalnych potrzeb. To nie jest wystarczająco jawny consent dla danych podwyższonego ryzyka.

**Dowody z audytu**
- `Kidfront/src/components/features/add-child-modal.tsx`
- `Kidfront/src/types/children.ts`
- `Kidback/src/kidback/users/schemas.py`

**Acceptance criteria**
- [ ] UI rozdziela zwykłe dane dziecka od danych zdrowotnych/specjalnych potrzeb.
- [ ] Consent health/special-needs jest jawny, opisany i niewymuszany automatycznie przez toggle.
- [ ] Formularz nie wysyła danych zdrowotnych do `notes`.

**Pliki / miejsca w repo**
- `Kidfront/src/components/features/add-child-modal.tsx`
- `Kidfront/src/types/children.ts`
- `Kidfront/src/lib/api/children.ts`

**Notes / risks**  
Treść zgód wymaga potwierdzenia prawnego; task dotyczy technicznego rozdzielenia i UX.

### [F1-FE-007] Naprawić invitation API drift

**Stream**: frontend  
**Phase**: 1  
**Priority**: P1  
**Type**: bug  
**Effort**: S (≤1d)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F0-FOUND-003]

**Problem / Kontekst**  
Frontend używa endpointów zaproszeń, których backend nie ma. Accept invitation flow dla zespołu organizatora jest przez to broken.

**Dowody z audytu**
- `Kidfront/src/lib/api/auth.ts`
- `Kidfront/src/app/(auth)/accept-invitation/page.tsx`
- `Kidback/src/kidback/auth/router.py`

**Acceptance criteria**
- [ ] FE używa `/auth/invitations/lookup`, `/accept`, `/reject`.
- [ ] Expired/used/not found invitation ma poprawny komunikat.
- [ ] Staff invite happy path ma test API/client.

**Pliki / miejsca w repo**
- `Kidfront/src/lib/api/auth.ts`
- `Kidfront/src/app/(auth)/accept-invitation/page.tsx`
- `Kidfront/src/types/organization.ts`

**Notes / risks**  
Niski effort, duży wpływ na onboarding zespołu.

### [F1-FE-008] Usunąć dummy NIP/GUS i fałszywe verified states

**Stream**: frontend  
**Phase**: 1  
**Priority**: P1  
**Type**: bug  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F0-BE-001]

**Problem / Kontekst**  
Onboarding symuluje GUS lookup po NIP i pokazuje dane firmy lokalnie. Success page potrafi sugerować status zweryfikowany, mimo że backend może mieć pending.

**Dowody z audytu**
- `Kidfront/src/app/(organizer)/onboarding/setup/page.tsx`
- `Kidfront/src/app/(organizer)/onboarding/success/page.tsx`
- `Kidback/src/kidback/organizations/service.py`

**Acceptance criteria**
- [ ] UI pokazuje wyłącznie verification status z backendu.
- [ ] Dummy lookup nie udaje GUS; jeśli brak integracji, copy mówi o ręcznej weryfikacji.
- [ ] REGON/KRS/VAT fields nie są pokazywane jako pobrane automatycznie bez realnego źródła.

**Pliki / miejsca w repo**
- `Kidfront/src/app/(organizer)/onboarding/setup/page.tsx`
- `Kidfront/src/app/(organizer)/onboarding/success/page.tsx`
- `Kidfront/src/lib/api/organizations.ts`

**Notes / risks**  
To jest trust copy. Lepiej być szczerym niż udawać integrację.

### [F1-FE-009] Zastąpić mock/static parent pages realnymi danymi albo ukryć z nav

**Stream**: frontend  
**Phase**: 1  
**Priority**: P1  
**Type**: feature  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F1-FE-003]

**Problem / Kontekst**  
`favorites`, `messages`, `payments` i część dashboardu rodzica są statyczne albo empty. Jeśli zostaną w nawigacji, wyglądają jak działające funkcje i podważą zaufanie po zakupie.

**Dowody z audytu**
- `Kidfront/src/app/(dashboard)/my-account/favorites/page.tsx`
- `Kidfront/src/app/(dashboard)/my-account/messages/page.tsx`
- `Kidfront/src/app/(dashboard)/my-account/payments/page.tsx`
- `Kidfront/src/app/(dashboard)/layout.tsx`

**Acceptance criteria**
- [ ] Każda widoczna pozycja w parent nav ma realne dane albo jasny disabled/coming-later state.
- [ ] Brak mocków udających opinie, płatności lub wiadomości produkcyjne.
- [ ] Empty/error/loading states są odróżnione.

**Pliki / miejsca w repo**
- `Kidfront/src/app/(dashboard)/my-account/*`
- `Kidfront/src/app/(dashboard)/layout.tsx`
- `Kidfront/src/mocks/`

**Notes / risks**  
Ukrycie funkcji jest lepsze niż fałszywy placeholder.

### [F2-FE-010] Uporządkować SEO i polskie route contract

**Stream**: frontend  
**Phase**: 2  
**Priority**: P1  
**Type**: feature  
**Effort**: L (1 tydz.)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F1-FE-003]

**Problem / Kontekst**  
Publiczne trasy są client-only, metadata globalne jest generyczne, nie ma `/szukaj` i `/oferta/[slug]`. Dla marketplace'u discovery/SEO jest krytyczne, ale nie może blokować Fazy 0.

**Dowody z audytu**
- `Kidfront/src/app/layout.tsx`
- `Kidfront/src/app/(parent)/all-activities/page.tsx`
- `Kidfront/src/app/(parent)/offers/[id]/page.tsx`
- `Kidback/src/kidback/offers/models.py`

**Acceptance criteria**
- [ ] Public search/detail mają metadata title/description/OG/canonical.
- [ ] Prywatne routes mają `noindex`.
- [ ] Decyzja: wdrożyć `/szukaj`/`/oferta/[slug]` albo redirect/canonical z obecnych URL.
- [ ] JSON-LD Event/Course/LocalBusiness jest dodany dla ofert, jeśli dane są kompletne.

**Pliki / miejsca w repo**
- `Kidfront/src/app/(parent)/`
- `Kidfront/src/app/layout.tsx`
- `Kidback/src/kidback/offers/`

**Notes / risks**  
Nie robić SEO przed domknięciem booking lifecycle.

### [F2-FE-011] Dodać a11y i responsive pass dla core flows

**Stream**: frontend  
**Phase**: 2  
**Priority**: P1  
**Type**: test  
**Effort**: M (2-3d)  
**Evidence status**: SUSPECTED  
**Dependencies**: [F1-FE-003]

**Problem / Kontekst**  
Statycznie widać dużo custom controls, dialogów i długich formularzy. Nie wykonano viewport/screen reader/runtime a11y pass, a core booking/onboarding muszą działać na mobile.

**Dowody z audytu**
- `Kidfront/src/components/features/offer-detail/booking-checkout-card.tsx`
- `Kidfront/src/app/(organizer)/offers/new/*`
- `Kidfront/src/app/(organizer)/calendar/page.tsx`
- Brak Playwright/a11y tests

**Acceptance criteria**
- [ ] Core flows działają na 375px, 393px, 768px i 1280px bez overflow blokującego akcje.
- [ ] Dialogi mają focus trap, labels i keyboard navigation.
- [ ] 409 no capacity, 422 validation i payment pending mają screen-reader readable states.

**Pliki / miejsca w repo**
- `Kidfront/src/components/ui/`
- `Kidfront/src/components/features/offer-detail/`
- `Kidfront/src/app/(organizer)/`

**Notes / risks**  
Nie trzeba AAA. WCAG AA baseline na ścieżkach płatności i danych dziecka.

## Taski: Product

### [F0-PROD-001] Ustalić merchant of record, payout i refund operating model

**Stream**: product  
**Phase**: 0  
**Priority**: P0  
**Type**: research  
**Effort**: M (2-3d)  
**Evidence status**: SUSPECTED  
**Dependencies**: brak

**Problem / Kontekst**  
Repo ma payments, ledger, refunds, invoices i vouchers, ale nie potwierdza, kto jest merchant of record, kto wystawia fakturę rodzicowi i kto trzyma środki. Bez tej decyzji płatności, faktury, refundy i payouty będą implementowane sprzecznie.

**Dowody z audytu**
- `Kidback/src/kidback/payments/models.py`
- `Kidback/src/kidback/invoices/models.py`
- `Kidback/src/kidback/organizations/models.py`
- Brak payout modelu/provider flow

**Acceptance criteria**
- [ ] PO/księgowość/prawnik podpisują jeden model: Kiddosy MoR albo organizer MoR.
- [ ] Model określa fakturowanie, payout timing, refund ownership i dispute handling.
- [ ] Backend tasks payments/invoices mają zależności od tej decyzji.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/payments/`
- `Kidback/src/kidback/invoices/`
- `Kidback/src/kidback/organizations/`

**Notes / risks**  
To może zablokować wybór providera płatności bardziej niż kod.

### [F1-PROD-002] Zbudować minimalny trust & safety workflow

**Stream**: product  
**Phase**: 1  
**Priority**: P0  
**Type**: compliance  
**Effort**: L (1 tydz.)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F0-BE-001], [F1-FE-008]

**Problem / Kontekst**  
System ma verification status, ale nie ma kompletnego workflow manual review, dokumentów, decyzji i widoczności dla rodzica. Marketplace dziecięcy potrzebuje minimum zaufania przed publiczną sprzedażą.

**Dowody z audytu**
- `Kidback/src/kidback/organizations/models.py`
- `Kidback/src/kidback/organizations/service.py`
- `Kidfront/src/app/(organizer)/onboarding/setup/page.tsx`
- `Kidback/src/kidback/offers/service.py`

**Acceptance criteria**
- [ ] Organizator widzi status: draft/pending/rejected/verified i checklistę braków.
- [ ] Internal/manual review może approve/reject z reason i audit log.
- [ ] Rodzic widzi tylko prawdziwy status weryfikacji albo nic, bez fałszywego badge.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/organizations/`
- `Kidback/src/kidback/offers/`
- `Kidfront/src/app/(organizer)/onboarding/`
- `Kidfront/src/app/(parent)/offers/[id]/page.tsx`

**Notes / risks**  
GUS/BIR1 i biała lista VAT mogą być później; manual review wystarczy na 10-20 organizatorów.

### [F1-PROD-003] Ograniczyć CRM organizatora do danych potrzebnych operacyjnie

**Stream**: product  
**Phase**: 1  
**Priority**: P1  
**Type**: compliance  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F0-BE-002], [F0-FOUND-001]

**Problem / Kontekst**  
Customer endpoint zwraca nazwiska dzieci i daty urodzenia bez tej samej filtracji zgód co attendance. CRM jest potrzebny, ale musi minimalizować dane dziecka.

**Dowody z audytu**
- `Kidback/src/kidback/bookings/service.py`
- `Kidback/src/kidback/attendance/service.py`
- `Kidfront/src/app/(organizer)/customers/page.tsx`

**Acceptance criteria**
- [ ] Customer list respektuje `consent_last_name_visible`.
- [ ] DOB/wiek jest zwracany tylko w zakresie potrzebnym do zajęć.
- [ ] Health/special-needs data nie trafia do ogólnego CRM.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/bookings/service.py`
- `Kidback/src/kidback/bookings/schemas.py`
- `Kidfront/src/app/(organizer)/customers/page.tsx`

**Notes / risks**  
Export CSV dopiero po regułach dostępu i audit log.

### [F1-PROD-004] Rozszerzyć komunikację transakcyjną MVP

**Stream**: product  
**Phase**: 1  
**Priority**: P1  
**Type**: feature  
**Effort**: L (1 tydz.)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F1-BE-006]

**Problem / Kontekst**  
Obecnie są minimalne template’y booking/waitlist. Brakuje payment receipt, cancellation/refund, reminder 24h, organizer notification i jasnego rozróżnienia transactional vs marketing.

**Dowody z audytu**
- `Kidback/src/kidback/messages/service.py`
- `Kidback/src/kidback/worker/jobs/domain_events.py`
- `Kidfront/src/app/(dashboard)/my-account/messages/page.tsx`

**Acceptance criteria**
- [ ] Confirmation, payment receipt, cancellation, refund, waitlist i reminder 24h mają template i event trigger.
- [ ] Transactional emails nie zależą od marketing opt-in.
- [ ] Parent messages UI jest realne albo usunięte z nav.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/messages/`
- `Kidback/src/kidback/worker/jobs/domain_events.py`
- `Kidfront/src/app/(dashboard)/my-account/messages/page.tsx`

**Notes / risks**  
SMS odłożyć do Fazy 3; email wystarczy na soft launch.

### [F1-PROD-005] Domknąć waitlist lifecycle rodzica

**Stream**: product  
**Phase**: 1  
**Priority**: P1  
**Type**: feature  
**Effort**: M (2-3d)  
**Evidence status**: CONFIRMED  
**Dependencies**: [F1-FE-003]

**Problem / Kontekst**  
Backend i offer detail pozwalają dołączyć do waitlist, ale konto rodzica nie ma realnego lifecycle list oczekujących. Rodzic powinien widzieć, opuścić i zaakceptować ofertę miejsca.

**Dowody z audytu**
- `Kidfront/src/lib/api/waitlist.ts`
- `Kidback/src/kidback/waitlist/router.py`
- `Kidfront/src/components/features/offer-detail/booking-checkout-card.tsx`

**Acceptance criteria**
- [ ] Rodzic widzi swoje waitlist entries w koncie.
- [ ] Może opuścić listę.
- [ ] Offer from waitlist ma expiry i tworzy hold/payment path.

**Pliki / miejsca w repo**
- `Kidfront/src/lib/api/waitlist.ts`
- `Kidfront/src/app/(dashboard)/my-account/`
- `Kidback/src/kidback/waitlist/`

**Notes / risks**  
Nie musi być rozbudowana kolejka komunikatów; musi być czytelny status.

### [F2-PROD-006] Usunąć mock trust albo zbudować reviews MVP

**Stream**: product  
**Phase**: 2  
**Priority**: P1  
**Type**: feature  
**Effort**: M (2-3d)  
**Evidence status**: NOT FOUND  
**Dependencies**: [F1-FE-003]

**Problem / Kontekst**  
Backend reviews/ratings nie istnieje, a frontend ma komponenty/mocki opinii i trust sections. Publiczny marketplace nie może udawać opinii albo weryfikacji.

**Dowody z audytu**
- `Kidfront/src/mocks/offer-detail.ts`
- `Kidfront/src/components/features/offer-detail/offer-reviews.tsx`
- `Kidfront/src/components/features/offer-detail/offer-trust.tsx`
- Brak backend `reviews` module

**Acceptance criteria**
- [ ] Mock reviews/trust nie są widoczne jako realne dane produkcyjne.
- [ ] Jeśli reviews są w MVP, można dodać opinię tylko po odbytej rezerwacji.
- [ ] Jest moderation/report abuse baseline albo funkcja jest odłożona.

**Pliki / miejsca w repo**
- `Kidfront/src/mocks/`
- `Kidfront/src/components/features/offer-detail/`
- `Kidback/src/kidback/`

**Notes / risks**  
Reviews mogą poczekać, ale fake trust nie.

### [F3-PROD-007] Świadomie odłożyć advanced CRM, SMS i rekomendacje

**Stream**: product  
**Phase**: 3  
**Priority**: P2  
**Type**: research  
**Effort**: S (≤1d)  
**Evidence status**: ASSUMPTION  
**Dependencies**: [F1-PROD-003], [F1-PROD-004]

**Problem / Kontekst**  
Prompt wymienia wiele funkcji dodatkowych. Przy 4 miesiącach do launchu priorytetem jest booking/payment/trust, nie ML recommendations, native app, advanced automation czy pełny CRM.

**Dowody z audytu**
- Brak backend reviews/recommendations/SMS provider.
- `Kidback/src/kidback/messages/` email-only baseline.
- `Kidfront/src/app/(dashboard)/my-account/favorites/page.tsx` static.

**Acceptance criteria**
- [ ] Roadmapa oznacza SMS, segmentation, recommendations, referral, PWA/native app jako post-launch.
- [ ] MVP UI nie obiecuje funkcji F3 jako działających.
- [ ] Provider interfaces są minimalne tam, gdzie późniejsza funkcja realnie wymaga hooka.

**Pliki / miejsca w repo**
- `Kidfront/src/app/(dashboard)/`
- `Kidback/src/kidback/messages/`
- `docs/audit/v2/AUDIT.md`

**Notes / risks**  
To jest decyzja budżetowa: 1k DAU, nie 1M DAU.

## Taski: Ops

### [F0-OPS-001] Usunąć i zrotować sekret Stripe z repo

**Stream**: ops  
**Phase**: 0  
**Priority**: P0  
**Type**: security  
**Effort**: S (≤1d)  
**Evidence status**: CONFIRMED  
**Dependencies**: brak

**Problem / Kontekst**  
Tracked Bruno env zawiera realnie wyglądający Stripe test secret key. Nawet test key powinien być uznany za skompromitowany, bo może wykonywać operacje w sandboxie i utrwala zły proces.

**Dowody z audytu**
- `Kidback/bruno/environments/local.bru`
- `git -C Kidback ls-files .env bruno/environments/local.bru`
- `Kidback/.gitignore`

**Acceptance criteria**
- [ ] Klucz jest zrotowany/unieważniony w Stripe.
- [ ] Bruno env nie zawiera sekretów; używa placeholderów albo local ignored env.
- [ ] Secret scanning blokuje podobny commit.

**Pliki / miejsca w repo**
- `Kidback/bruno/environments/local.bru`
- `Kidback/bruno/.gitignore`
- `.github/workflows/` albo odpowiednik

**Notes / risks**  
Nie przepisywać wartości sekretu w ticketach ani logach.

### [F0-OPS-002] Dodać CI quality gate dla backendu i frontendu

**Stream**: ops  
**Phase**: 0  
**Priority**: P0  
**Type**: infra  
**Effort**: M (2-3d)  
**Evidence status**: NOT FOUND  
**Dependencies**: brak

**Problem / Kontekst**  
Repo nie ma `.github/workflows` ani innego pipeline. Lokalne testy przechodzą, ale nic nie blokuje merge z rozbitym auth kontraktem, sekretami, failing migration albo buildem.

**Dowody z audytu**
- Brak `.github/workflows`
- `Kidback/Makefile`
- `Kidfront/package.json`
- Runtime checks: ruff/mypy/pytest/tsc/lint/vitest pass lokalnie

**Acceptance criteria**
- [ ] PR blokuje na backend `ruff`, `mypy`, `pytest`, `alembic upgrade head`, `alembic check`.
- [ ] PR blokuje na frontend `eslint`, `tsc --noEmit`, `vitest`.
- [ ] Secret scan jest częścią pipeline.

**Pliki / miejsca w repo**
- `.github/workflows/` albo `.gitea/workflows/`
- `Kidback/Makefile`
- `Kidfront/package.json`

**Notes / risks**  
Nie trzeba drogiego CI. GitHub/Gitea Actions wystarczą.

### [F0-OPS-003] Wdrożyć backup/restore PostgreSQL i MinIO

**Stream**: ops  
**Phase**: 0  
**Priority**: P0  
**Type**: infra  
**Effort**: M (2-3d)  
**Evidence status**: NOT FOUND  
**Dependencies**: brak

**Problem / Kontekst**  
Repo nie zawiera `pg_dump`, MinIO backup, offsite storage, retention ani test restore. System trzyma dane dzieci, rezerwacje, płatności i faktury; bez restore backupy nie istnieją operacyjnie.

**Dowody z audytu**
- `Kidback/docker-compose.yml`
- Brak `docs/runbook/`
- Brak `backup`/`restore` scripts
- `Kidback/TODO.md`

**Acceptance criteria**
- [ ] Daily encrypted Postgres backup z retencją i offsite.
- [ ] MinIO backup/versioning dla invoices/documents/media według klasy danych.
- [ ] Test restore jest wykonany i opisany krok po kroku.

**Pliki / miejsca w repo**
- `docs/runbook/`
- `ops/` albo `scripts/`
- `Kidback/docker-compose.yml`

**Notes / risks**  
Offsite może być tani storage; najważniejszy jest test restore.

### [F0-OPS-004] Wdrożyć RODO foundation: DSAR, retencja, usunięcie/anonymizacja

**Stream**: ops  
**Phase**: 0  
**Priority**: P0  
**Type**: compliance  
**Effort**: L (1 tydz.)  
**Evidence status**: NOT FOUND  
**Dependencies**: [F0-BE-002], [F0-FOUND-005]

**Problem / Kontekst**  
Są consent booleans i timestampy, ale nie znaleziono exportu danych, right-to-be-forgotten/anonymization, retention policy ani procesorów danych. Przy danych dzieci i danych zdrowotnych to launch blocker.

**Dowody z audytu**
- `Kidback/src/kidback/users/models.py`
- `Kidback/src/kidback/users/service.py`
- `Kidback/src/kidback/attendance/service.py`
- Brak `docs/privacy` / `docs/runbook`

**Acceptance criteria**
- [ ] Istnieje procedura eksportu danych rodzica/dziecka.
- [ ] Istnieje procedura usunięcia/anonymizacji z wyjątkami księgowymi.
- [ ] Retencja logów, backupów, health/special-needs data i faktur jest opisana.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/users/`
- `Kidback/src/kidback/core/`
- `docs/`

**Notes / risks**  
Prawnik powinien potwierdzić podstawy prawne i teksty, ale repo musi mieć techniczny proces.

### [F1-OPS-005] Przygotować produkcyjny Docker/deploy baseline

**Stream**: ops  
**Phase**: 1  
**Priority**: P1  
**Type**: infra  
**Effort**: L (1 tydz.)  
**Evidence status**: NOT FOUND  
**Dependencies**: [F0-OPS-002]

**Problem / Kontekst**  
Jest lokalny docker-compose dla Postgres/Redis/MinIO/stripe-cli, ale brak Dockerfile API/worker, deploy scripts, reverse proxy/TLS i rollback path. DB/Redis/MinIO porty są wystawione na host w local compose.

**Dowody z audytu**
- `Kidback/docker-compose.yml`
- `Kidback/Makefile`
- Brak Dockerfile/deploy configs

**Acceptance criteria**
- [ ] API i worker mają production Dockerfile albo opisany deploy bez Dockerfile.
- [ ] Prod compose/systemd/reverse proxy ma healthcheck i rollback.
- [ ] DB/Redis/MinIO nie są publicznie wystawione w prod config.

**Pliki / miejsca w repo**
- `Dockerfile`
- `docker-compose.prod.yml`
- `docs/runbook/deploy.md`

**Notes / risks**  
VPS + Docker Compose wystarczy. Nie wchodzić w k8s.

### [F1-OPS-006] Wdrożyć observability MVP

**Stream**: ops  
**Phase**: 1  
**Priority**: P1  
**Type**: infra  
**Effort**: M (2-3d)  
**Evidence status**: PARTIAL  
**Dependencies**: [F1-OPS-005]

**Problem / Kontekst**  
Jest structlog i `/health`, ale brak error tracking, metrics, alertów, queue depth, worker health i frontend error logging. Worker może przestać przetwarzać płatności/eventy bez widocznego alertu.

**Dowody z audytu**
- `Kidback/src/kidback/app.py`
- `Kidback/src/kidback/core/logging.py`
- `Kidback/src/kidback/worker/main.py`
- `Kidback/src/kidback/api/router.py`

**Acceptance criteria**
- [ ] Error tracking dla backendu i frontendu działa w staging/prod.
- [ ] Uptime check monitoruje API health.
- [ ] Alerty obejmują error rate, worker heartbeat, queue depth/dead events, disk/DB connections.

**Pliki / miejsca w repo**
- `Kidback/src/kidback/app.py`
- `Kidback/src/kidback/worker/`
- `Kidfront/src/`
- `docs/runbook/observability.md`

**Notes / risks**  
Grafana Cloud free/self-host Prometheus/Loki albo Sentry free/Glitchtip wystarczą na MVP.

### [F1-OPS-007] Dodać security scanning i podstawowe security headers

**Stream**: ops  
**Phase**: 1  
**Priority**: P1  
**Type**: security  
**Effort**: M (2-3d)  
**Evidence status**: NOT FOUND  
**Dependencies**: [F0-OPS-002]

**Problem / Kontekst**  
Nie znaleziono gitleaks, Semgrep, pip-audit, npm audit scripts, Dependabot/Renovate, CSP/HSTS/X-Frame/X-Content-Type policy. Produkt obsługuje auth, płatności i dane dzieci.

**Dowody z audytu**
- Brak `.github/workflows`
- `Kidback/pyproject.toml`
- `Kidfront/package.json`
- `Kidback/src/kidback/app.py`

**Acceptance criteria**
- [ ] Secret scan, dependency audit i Semgrep CE są uruchamiane w CI.
- [ ] Security headers są ustawione przez app albo reverse proxy i testowane.
- [ ] Cookies w prod mają Secure/HttpOnly/SameSite zgodne z architekturą.

**Pliki / miejsca w repo**
- `.github/workflows/`
- `Kidback/src/kidback/app.py`
- reverse proxy config

**Notes / risks**  
Nie wymaga Snyk Pro. OSS/free tooling wystarczy.

### [F2-OPS-008] Dodać E2E smoke: Bruno/API i Playwright core flows

**Stream**: ops  
**Phase**: 2  
**Priority**: P1  
**Type**: test  
**Effort**: L (1 tydz.)  
**Evidence status**: NOT FOUND  
**Dependencies**: [F1-FE-003], [F1-PROD-002]

**Problem / Kontekst**  
Backend ma dużo testów unit/service/router, frontend ma 29 Vitestów helperowych, ale nie ma E2E happy path parent i organizer. Bruno jest manualne.

**Dowody z audytu**
- `Kidback/tests/`
- `Kidback/bruno/`
- `Kidfront/vitest.config.ts`
- Brak Playwright test config w repo

**Acceptance criteria**
- [ ] API smoke tworzy org/location/resource/offer/variant/session/hold/payment fake/booking/cancel.
- [ ] Playwright parent: register/login, search, detail, book/pay, my bookings.
- [ ] Playwright organizer: onboarding, publish offer, see booking.

**Pliki / miejsca w repo**
- `Kidback/bruno/`
- `Kidback/tests/`
- `Kidfront/tests/` albo `Kidfront/e2e/`
- CI workflow

**Notes / risks**  
Można użyć fake payment/test webhook zamiast realnych pieniędzy.

### [F2-OPS-009] Dodać legal pages i consent versioning

**Stream**: ops  
**Phase**: 2  
**Priority**: P1  
**Type**: compliance  
**Effort**: M (2-3d)  
**Evidence status**: NOT FOUND  
**Dependencies**: [F0-FE-002], [F0-OPS-004]

**Problem / Kontekst**  
Nie znaleziono realnych stron regulaminu, polityki prywatności, cookie consent ani wersjonowania zgód. Rejestracja linkuje do `#`.

**Dowody z audytu**
- `Kidfront/src/app/(auth)/sign-up/register/page.tsx`
- `Kidback/src/kidback/users/models.py`
- Brak `docs/` legal pages

**Acceptance criteria**
- [ ] Publiczne strony regulaminu, prywatności i cookies istnieją i mają `pl` content zatwierdzony przez prawników.
- [ ] Zgody zapisują wersję dokumentu i timestamp.
- [ ] Marketing opt-in jest oddzielny od transactional communications.

**Pliki / miejsca w repo**
- `Kidfront/src/app/`
- `Kidback/src/kidback/users/`
- `Kidback/alembic/versions/`

**Notes / risks**  
Treści prawne wymagają prawnika; implementacja ma zapisać wersje.

### [F2-OPS-010] Przygotować performance/load pre-launch

**Stream**: ops  
**Phase**: 2  
**Priority**: P2  
**Type**: test  
**Effort**: M (2-3d)  
**Evidence status**: NOT FOUND  
**Dependencies**: [F1-FE-003]

**Problem / Kontekst**  
Są indeksy performance, ale nie znaleziono k6/Locust, p95 targets, `pg_stat_statements`, slow query runbook ani load smoke dla search/checkout.

**Dowody z audytu**
- `Kidback/alembic/versions/o9p0q1r2s3t4_add_performance_indexes.py`
- `Kidback/alembic/versions/p0q1r2s3t4u5_add_missing_indexes.py`
- Brak `locust`/`k6` scripts

**Acceptance criteria**
- [ ] Zdefiniowane p95 targets dla search, offer detail, seat hold, payment intent.
- [ ] Load smoke 1k DAU scenario jest uruchamialny lokalnie/staging.
- [ ] Slow query i DB connection alerts są opisane.

**Pliki / miejsca w repo**
- `ops/load/`
- `docs/runbook/performance.md`
- `Kidback/alembic/versions/`

**Notes / risks**  
Nie testować 1M DAU. Wystarczy wykryć N+1 i brak indeksów przed soft launch.

## Tabela wszystkich tasków

| ID | Tytuł | Stream | Faza | Priority | Effort | Evidence status | Dependencies |
|---|---|---|---|---|---|---|---|
| F0-FOUND-001 | Egzekwować RBAC scope per location/resource/instructor | FOUND | 0 | P0 | L | CONFIRMED | brak |
| F0-FOUND-002 | Domknąć invariant format ↔ inventory ↔ booking FK | FOUND | 0 | P0 | M | CONFIRMED | brak |
| F0-FOUND-003 | Ustalić jeden kontrakt API i generować/egzekwować drift | FOUND | 0 | P1 | M | CONFIRMED | F0-FE-001 |
| F0-FOUND-004 | Rozdzielić publiczne media od prywatnych dokumentów storage | FOUND | 0 | P1 | M | CONFIRMED | F0-OPS-003 |
| F0-FOUND-005 | Dodać audit log dla wrażliwych akcji | FOUND | 0 | P1 | L | NOT FOUND | F0-FOUND-001, F0-BE-002 |
| F0-FOUND-006 | Uczynić migracje źródłem prawdy dla fresh DB | FOUND | 0 | P1 | M | CONFIRMED | F0-OPS-002 |
| F0-BE-001 | Zablokować publikację ofert bez weryfikacji organizatora | BE | 0 | P0 | M | CONFIRMED | brak |
| F0-BE-002 | Uporządkować dane dziecka i dane zdrowotne | BE | 0 | P0 | L | CONFIRMED | F0-FOUND-005 |
| F0-BE-003 | Wymusić idempotentny PaymentIntent per SeatHold | BE | 0 | P0 | M | CONFIRMED | brak |
| F1-BE-004 | Egzekwować anulacje i refundy ze snapshotu polityki | BE | 1 | P0 | L | CONFIRMED | F0-FOUND-002 |
| F1-BE-005 | Domknąć kaskadowe anulowanie sesji | BE | 1 | P1 | L | CONFIRMED | F1-BE-004 |
| F1-BE-006 | Naprawić DomainEvent i webhook retry lifecycle | BE | 1 | P1 | M | CONFIRMED | F0-BE-003 |
| F1-BE-007 | Naprawić voucher refund lifecycle | BE | 1 | P1 | M | CONFIRMED | F1-BE-004 |
| F1-BE-008 | Wdrożyć albo ukryć recurring billing | BE | 1 | P1 | L | CONFIRMED | F1-PROD-001 |
| F1-BE-009 | Naprawić `session_group_deleted` release reason | BE | 1 | P1 | S | CONFIRMED | brak |
| F1-BE-010 | Uzupełnić model faktur/VAT/zwrotów pod PL MVP | BE | 1 | P1 | L | CONFIRMED | F1-PROD-001 |
| F2-BE-011 | Uporządkować analytics/event taxonomy i metryki finansowe | BE | 2 | P1 | M | CONFIRMED | F1-BE-004 |
| F0-FE-001 | Naprawić kontrakt auth refresh cookie i session restore | FE | 0 | P0 | M | CONFIRMED | brak |
| F0-FE-002 | Naprawić rejestrację, zgody i linki prawne | FE | 0 | P0 | S | CONFIRMED | F0-FE-001 |
| F1-FE-003 | Domknąć Moje rezerwacje po płatności | FE | 1 | P0 | L | CONFIRMED | F0-FE-001, F1-BE-004 |
| F1-FE-004 | Dokończyć payment confirmation UX | FE | 1 | P1 | M | CONFIRMED | F1-FE-003 |
| F0-FE-005 | Dodać role-aware route guards | FE | 0 | P1 | M | CONFIRMED | F0-FE-001 |
| F0-FE-006 | Poprawić consent UI dla danych dziecka | FE | 0 | P1 | M | CONFIRMED | F0-BE-002 |
| F1-FE-007 | Naprawić invitation API drift | FE | 1 | P1 | S | CONFIRMED | F0-FOUND-003 |
| F1-FE-008 | Usunąć dummy NIP/GUS i fałszywe verified states | FE | 1 | P1 | M | CONFIRMED | F0-BE-001 |
| F1-FE-009 | Zastąpić mock/static parent pages realnymi danymi albo ukryć z nav | FE | 1 | P1 | M | CONFIRMED | F1-FE-003 |
| F2-FE-010 | Uporządkować SEO i polskie route contract | FE | 2 | P1 | L | CONFIRMED | F1-FE-003 |
| F2-FE-011 | Dodać a11y i responsive pass dla core flows | FE | 2 | P1 | M | SUSPECTED | F1-FE-003 |
| F0-PROD-001 | Ustalić merchant of record, payout i refund operating model | PROD | 0 | P0 | M | SUSPECTED | brak |
| F1-PROD-002 | Zbudować minimalny trust & safety workflow | PROD | 1 | P0 | L | CONFIRMED | F0-BE-001, F1-FE-008 |
| F1-PROD-003 | Ograniczyć CRM organizatora do danych potrzebnych operacyjnie | PROD | 1 | P1 | M | CONFIRMED | F0-BE-002, F0-FOUND-001 |
| F1-PROD-004 | Rozszerzyć komunikację transakcyjną MVP | PROD | 1 | P1 | L | CONFIRMED | F1-BE-006 |
| F1-PROD-005 | Domknąć waitlist lifecycle rodzica | PROD | 1 | P1 | M | CONFIRMED | F1-FE-003 |
| F2-PROD-006 | Usunąć mock trust albo zbudować reviews MVP | PROD | 2 | P1 | M | NOT FOUND | F1-FE-003 |
| F3-PROD-007 | Świadomie odłożyć advanced CRM, SMS i rekomendacje | PROD | 3 | P2 | S | ASSUMPTION | F1-PROD-003, F1-PROD-004 |
| F0-OPS-001 | Usunąć i zrotować sekret Stripe z repo | OPS | 0 | P0 | S | CONFIRMED | brak |
| F0-OPS-002 | Dodać CI quality gate dla backendu i frontendu | OPS | 0 | P0 | M | NOT FOUND | brak |
| F0-OPS-003 | Wdrożyć backup/restore PostgreSQL i MinIO | OPS | 0 | P0 | M | NOT FOUND | brak |
| F0-OPS-004 | Wdrożyć RODO foundation: DSAR, retencja, usunięcie/anonymizacja | OPS | 0 | P0 | L | NOT FOUND | F0-BE-002, F0-FOUND-005 |
| F1-OPS-005 | Przygotować produkcyjny Docker/deploy baseline | OPS | 1 | P1 | L | NOT FOUND | F0-OPS-002 |
| F1-OPS-006 | Wdrożyć observability MVP | OPS | 1 | P1 | M | PARTIAL | F1-OPS-005 |
| F1-OPS-007 | Dodać security scanning i podstawowe security headers | OPS | 1 | P1 | M | NOT FOUND | F0-OPS-002 |
| F2-OPS-008 | Dodać E2E smoke: Bruno/API i Playwright core flows | OPS | 2 | P1 | L | NOT FOUND | F1-FE-003, F1-PROD-002 |
| F2-OPS-009 | Dodać legal pages i consent versioning | OPS | 2 | P1 | M | NOT FOUND | F0-FE-002, F0-OPS-004 |
| F2-OPS-010 | Przygotować performance/load pre-launch | OPS | 2 | P2 | M | NOT FOUND | F1-FE-003 |

## Roadmapa 16 tygodni

**Sprint 1, tygodnie 1-2**

- Cel sprintu: zamknąć P0 security/auth/CI/secret/backup decisions.
- Taski: F0-OPS-001, F0-OPS-002, F0-FE-001, F0-FE-002, F0-PROD-001.
- Zależności: brak.
- Ryzyka: decyzja merchant-of-record może wymagać księgowej/prawnika.
- Definition of done: sekret zrotowany, CI blokuje PR, auth session restore działa, rejestracja działa, MoR/payout/refund model zapisany.

**Sprint 2, tygodnie 3-4**

- Cel sprintu: dane dzieci, RBAC, invariants, backup/restore.
- Taski: F0-FOUND-001, F0-FOUND-002, F0-BE-002, F0-OPS-003, F0-OPS-004, F0-FOUND-005, F0-FOUND-006, F0-FE-005, F0-FE-006.
- Zależności: F0-FE-001, F0-OPS-002.
- Ryzyka: health data model może wymagać migracji danych z `notes`.
- Definition of done: scope RBAC testowany, format/FK testowany, backup restore wykonany, health/special-needs data rozdzielone.

**Sprint 3, tygodnie 5-6**

- Cel sprintu: trust & safety i publish gate.
- Taski: F0-BE-001, F1-PROD-002, F1-FE-008, F0-FOUND-003, F0-FOUND-004.
- Zależności: F0-OPS-003, F0-BE-002.
- Ryzyka: brak internal admin UI; można zacząć od prostego endpointu/manual DB z audit logiem.
- Definition of done: niezweryfikowany org nie publikuje, onboarding nie udaje GUS, storage public/private rozdzielony.

**Sprint 4, tygodnie 7-8**

- Cel sprintu: parent booking lifecycle po płatności.
- Taski: F0-BE-003, F1-FE-003, F1-FE-004, F1-BE-006, F1-BE-009.
- Zależności: auth i invariants.
- Ryzyka: webhook delay/fake payment test musi być prosty.
- Definition of done: rodzic po test payment widzi rezerwację, pending/confirmed/cancelled states działają, PaymentIntent nie duplikuje się.

**Sprint 5, tygodnie 9-10**

- Cel sprintu: cancel/refund/waitlist i komunikacja transakcyjna.
- Taski: F1-BE-004, F1-BE-005, F1-BE-007, F1-PROD-004, F1-PROD-005.
- Zależności: F1-FE-003, F1-BE-006.
- Ryzyka: polityka anulowania wymaga decyzji PO.
- Definition of done: cancel z policy snapshot tworzy refund/credit status i mail, waitlist jest widoczny w koncie rodzica.

**Sprint 6, tygodnie 11-12**

- Cel sprintu: organizer operations, CRM minimal, billing PL, recurring decision.
- Taski: F1-PROD-003, F1-BE-008, F1-BE-010, F1-FE-007, F1-FE-009, F1-OPS-005.
- Zależności: F0-FOUND-001, F0-BE-002.
- Ryzyka: faktury/VAT wymagają księgowej; recurring prawdopodobnie ukryć na MVP.
- Definition of done: CRM nie wycieka danych dzieci, recurring jest albo działający albo niewidoczny, deploy baseline istnieje.

**Sprint 7, tygodnie 13-14**

- Cel sprintu: polish: SEO, legal, observability, security headers, E2E.
- Taski: F2-FE-010, F2-FE-011, F1-OPS-006, F1-OPS-007, F2-OPS-008, F2-OPS-009, F2-BE-011.
- Zależności: core flow.
- Ryzyka: Playwright może ujawnić mobile/layout debt.
- Definition of done: E2E happy paths zielone, legal pages istnieją, monitoring/alerts działają, SEO baseline dla publicznych ofert.

**Sprint 8, tygodnie 15-16**

- Cel sprintu: pre-launch hardening i closed beta.
- Taski: F2-OPS-010, F2-PROD-006, F3-PROD-007 oraz bugfixes z E2E/bety.
- Zależności: wszystkie P0/P1 core.
- Ryzyka: payment provider PL może przesunąć launch, jeśli decyzja MoR zapadnie późno.
- Definition of done: 10-20 organizatorów w closed beta, backup restore potwierdzony, alerts działają, hard launch dopiero po 1-2 tygodniach obserwacji.

## Rekomendacje strategiczne

**Email**

- Rekomendacja: Brevo albo Resend, nie własny SMTP na start.
- Koszt: Brevo free do 300 emails/day według strony Brevo; Resend ma free/startup-friendly model, ale aktualne limity trzeba potwierdzić przed wyborem.
- Free/OSS: Mailpit/Mailhog lokalnie; Brevo free na staging/early MVP.
- Powód biznesowy: transactional email musi działać przy booking/refund/cancel.
- Powód techniczny: webhook/event templates wystarczą; nie potrzebny HubSpot.
- Kiedy zmienić: po przekroczeniu free tier albo problemach deliverability.
- Źródła: https://www.brevo.com/products/marketing-platform/, https://resend.com/pricing

**SMS**

- Rekomendacja: odłożyć do Fazy 3; na MVP tylko email.
- Koszt: 0 zł miesięcznie, dopóki nie wdrożone; potem pay-per-SMS u dostawcy.
- Free/OSS: brak sensownego OSS do wysyłki SMS bez operatora.
- Powód biznesowy: SMS jest pomocny przy reminderach, ale nie blokuje soft launchu.
- Powód techniczny: najpierw event taxonomy i notification preferences.
- Kiedy zmienić: gdy no-show/reminder email nie wystarcza.

**CDN**

- Rekomendacja: Cloudflare Free na domenę i cache; BunnyCDN jako tani paid fallback dla media.
- Koszt: Cloudflare Free 0 USD; Bunny Europe/NA w publicznym cenniku pokazuje 5 TB za 50 USD, czyli ok. 0.01 USD/GB.
- Free/OSS: Cloudflare Free.
- Powód biznesowy: szybkie zdjęcia ofert i ochrona DNS/TLS.
- Powód techniczny: MinIO bez CDN może być OK w becie, ale media powinny mieć cache/prod host.
- Kiedy zmienić: gdy media transfer zacznie obciążać VPS/MinIO albo potrzebne image optimization.
- Źródła: https://www.cloudflare.com/plans/, https://bunny.net/pricing/

**Storage**

- Rekomendacja: MinIO zostawić, ale rozdzielić public/private i dodać backup/offsite.
- Koszt: koszt dysku/VPS; offsite object storage zależny od providera, baseline 5-15 EUR/mies. dla małego MVP.
- Free/OSS: MinIO OSS.
- Powód biznesowy: kontrola kosztów przy małej skali.
- Powód techniczny: S3-compatible API już jest w repo.
- Kiedy zmienić: gdy backup/ops MinIO zacznie kosztować więcej niż managed object storage.

**Monitoring/error tracking**

- Rekomendacja: Grafana Cloud Free + Sentry Free/Glitchtip self-host na start.
- Koszt: Grafana Cloud Free 0 USD z limitami logów/retencji; paid pay-as-you-go po przekroczeniu. Sentry paid nie rekomendowane jako wymagane MVP.
- Free/OSS: Prometheus + Loki + Grafana self-host, Glitchtip.
- Powód biznesowy: widzieć payment/webhook/worker failures.
- Powód techniczny: request logs już są strukturyzowane; łatwo wysłać metryki/logi.
- Kiedy zmienić: gdy free tier nie mieści produkcji lub zespół nie utrzymuje self-host.
- Źródło: https://grafana.com/pricing/

**Uptime**

- Rekomendacja: UptimeRobot/BetterStack free/low-cost albo Grafana Synthetics free.
- Koszt: 0 USD baseline, płatne dopiero przy większej liczbie checks/SMS.
- Free/OSS: własny cron healthcheck, ale zewnętrzny uptime jest lepszy.
- Powód biznesowy: API down przed zajęciami to utrata zaufania.
- Powód techniczny: `/api/v1/health` już istnieje.
- Kiedy zmienić: gdy potrzebne SMS/on-call escalation.
- Źródło: https://uptimerobot.com/pricing/

**Payments**

- Rekomendacja: na testy zostawić Stripe; przed launch wybrać świadomie Stripe z P24/BLIK albo polskiego providera P24/PayU/Tpay.
- Koszt miesięczny: zwykle 0 zł fixed w Stripe; fee transakcyjne osobno. Stripe PL publicznie pokazuje 1.5% + 1.00 zł dla standard EEA cards, BLIK 1.6% + 1.00 zł, Przelewy24 1.9% + 1.00 zł.
- Free/OSS: brak, płatności wymagają PSP.
- Powód biznesowy: BLIK/szybkie przelewy są ważniejsze dla polskich rodziców niż karta-only UX.
- Powód techniczny: webhook idempotency i provider abstraction muszą być stabilne.
- Kiedy zmienić: gdy MoR/payout model wymaga PSP marketplace/split payouts albo lepszych stawek.
- Źródło: https://stripe.com/en-pl/pricing, https://www.przelewy24.pl/oferta/tabela-prowizji-i-oplat

**Search**

- Rekomendacja: Postgres FTS + `pg_trgm`/geo indexes, nie Algolia.
- Koszt: 0 zł poza DB.
- Free/OSS: Postgres.
- Powód biznesowy: 1k DAU nie uzasadnia płatnej wyszukiwarki.
- Powód techniczny: repo już używa `unaccent`, FTS i geo functions.
- Kiedy zmienić: po realnym problemie jakości/wydajności search na produkcji.

**Feature flags**

- Rekomendacja: env vars albo prosta tabela Postgres dla kill switches.
- Koszt: 0 zł.
- Free/OSS: własna tabela.
- Powód biznesowy: wyłączanie payments/provider/features w becie.
- Powód techniczny: LaunchDarkly to overkill.
- Kiedy zmienić: po potrzebie per-user rollouts/A-B tests.

**Hosting/database**

- Rekomendacja: VPS EU + Docker Compose na MVP, rozważyć managed Postgres dopiero po becie.
- Koszt baseline: VPS 8-20 EUR/mies. plus backup volume. Hetzner docs pokazują nowsze cloud ceny w zakresie kilku-kilkunastu EUR dla małych instancji.
- Free/OSS: Docker Compose, Postgres, Redis, MinIO.
- Powód biznesowy: niski burn.
- Powód techniczny: stack prosty, worker/API/DB nie wymagają k8s.
- Kiedy zmienić: gdy backup/restore/DB admin stanie się większym ryzykiem niż koszt managed DB.
- Źródło: https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/

## Otwarte pytania do product ownera

1. Kto jest merchant of record: Kiddosy czy organizator?
2. Kto wystawia fakturę rodzicowi: Kiddosy, organizator, czy oba podmioty w różnych przypadkach?
3. Czy Kiddosy trzyma środki i wypłaca organizatorom, czy PSP robi settlement bezpośrednio?
4. Czy recurring billing ma być w soft launchu, czy ukrywamy go do post-launch?
5. Czy organizator może publikować przed pełną weryfikacją w closed beta, a jeśli tak, kto robi override?
6. Jakie dokumenty zbieramy od organizatora i jak długo je trzymamy?
7. Czy wymagamy weryfikacji instruktora przed zajęciami z dziećmi?
8. Jaka jest bazowa polityka anulowania MVP i czy organizator może ją nadpisać?
9. Refund na metodę płatności, voucher/credit czy oba od launchu?
10. Czy dziecko musi mieć profil przed rezerwacją?
11. Czy rodzic może rezerwować bez konta?
12. Czy launch jest jedno miasto/pilotaż, czy cała Polska?
13. Czy publiczne opinie/reviews są wymagane przed launch, czy usuwamy mock trust?
14. Jakie dane zdrowotne/specjalne potrzeby realnie zbieramy i komu wolno je widzieć?
15. Czy wymagamy BLIK/szybkich przelewów w pierwszym płatnym launchu?

## Budżetowy bottom line

**Baseline MVP, 10-20 organizatorów, soft launch**

- VPS: 8-20 EUR/mies.
- Storage/volume/backup: 5-15 EUR/mies.
- CDN/DNS/TLS: 0 USD Cloudflare Free albo kilka USD Bunny przy transferze.
- Email: 0 USD/PLN na free tier do małej skali; 10-20 EUR/USD po przekroczeniu.
- Monitoring/error tracking: 0 USD na free tiers/self-host, ewentualnie 10-30 USD dla wygody.
- Uptime: 0 USD baseline.
- Analytics: 0 USD, Postgres/Recharts.
- Backups offsite: 5-15 EUR/mies.
- Domeny: ok. 50-150 PLN/rok, zależnie od TLD.
- Payments: 0 fixed zwykle; fee transakcyjne osobno, orientacyjnie 1.3-2.0% + fixed fee dla PL methods/cards zależnie od providera i metody.

Szacunek baseline: około 20-60 EUR/mies. plus payment fees i domeny.

**Wariant 10k DAU**

- VPS/app/worker: 40-120 EUR/mies. albo rozdzielenie API/worker.
- DB: self-host 30-100 EUR/mies. z backupami albo managed Postgres drożej, ale mniej ryzyka operacyjnego.
- Storage/CDN: 10-100 EUR/mies. zależnie od zdjęć/video i transferu.
- Email: 20-100 EUR/mies. zależnie od wolumenu przypomnień.
- Observability: 0-100 EUR/mies. jeśli free tiers nie wystarczą.
- Backups: 20-80 EUR/mies.
- Payments: fee transakcyjne dominuje nad fixed tooling.

Szacunek 10k DAU: około 150-500 EUR/mies. plus payment fees. To nadal nie uzasadnia k8s, Datadoga, Algolii, Vanty/Draty ani LaunchDarkly.

## Założenia, ograniczenia i rzeczy niezweryfikowane

- Audyt wykonano na stanie repo i lokalnym runtime 2026-05-16.
- Nie wprowadzano zmian w kodzie aplikacji; jedynym deliverable jest ten plik.
- Uruchomienie API do smoke testów utworzyło kilka testowych użytkowników w lokalnej DB; nie modyfikowano repo kodu.
- Poprzednie audyty `docs/audit/` i `~/Desktop/audyt-kidos/agent-*.md` nie zostały znalezione w tym workspace. `Kidback/TODO.md` istnieje, ale wnioski w tym pliku oparto na aktualnym kodzie/runtime.
- Statusy prawne/podatkowe są techniczną oceną gotowości systemu, nie poradą prawną ani księgową.
- Ceny narzędzi są orientacyjne i oparte o publiczne strony dostępne 2026-05-16; przed zakupem trzeba potwierdzić aktualny cennik.
- Nie wykonano pełnego Bruno E2E, Playwright, Lighthouse ani realnej płatności.
- Nie sprawdzono produkcyjnej domeny, TLS, reverse proxy ani faktycznego hostingu, bo repo nie zawiera prod infra.
- Nie potwierdzono CDN przed MinIO; obecny kod wskazuje localhost/direct storage URL i brak produkcyjnego remote pattern.
- Nie potwierdzono Przelewy24/PayU/Tpay/BLIK jako natywnych integracji w kodzie; znaleziono Stripe-only backend.
- Nie potwierdzono reviews/ratings backendu.
- Nie potwierdzono pełnej izolacji scope dla każdego edge endpointu runtime; znalezione luki są wystarczające do taska P0.
