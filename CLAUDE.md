# KidOS — Kiddosy Monorepo

## What
Kiddosy: marketplace zajec dla dzieci (edukacja, sport, sztuka) w Polsce.
- **Kidback/** — FastAPI REST API + ARQ async worker (Python 3.13, PostgreSQL 18, Redis)
- **Kidfront/** — Next.js 15 frontend (React 19, TypeScript, Tailwind v4, Zustand)

## Architecture
- Backend API: `http://localhost:8000/api/v1` | Frontend: `http://localhost:3000`
- CORS: backend pozwala na localhost:3000
- Auth: JWT Bearer tokens (access 30min + refresh 30 dni)
- Waluta: PLN, kwoty jako Decimal z backendu
- Core domain model: Offer -> Variant -> Session -> SeatHold -> Booking/Enrollment
- PRD z business logic: `Kidfront/PRD.md`

## Commands (root)
- `make setup` — setup obu projektow
- `make run` — wszystko w jednym terminalu, Ctrl+C zamyka

## API contract — where to look
Backend jest modularny: `Kidback/src/kidback/<module>/`

| Czego szukasz | Gdzie patrzec |
|---------------|---------------|
| Wszystkie routy (central router) | `Kidback/src/kidback/api/router.py` |
| Endpointy modulu | `Kidback/src/kidback/<module>/router.py` |
| Request/Response ksztalty | `Kidback/src/kidback/<module>/schemas.py` |
| Modele DB + enumy | `Kidback/src/kidback/<module>/models.py` |
| Error classes | `Kidback/src/kidback/core/errors.py` |
| Auth (JWT dependency) | `Kidback/src/kidback/auth/deps.py` |
| Org/RBAC deps | `Kidback/src/kidback/organizations/deps.py` + `rbac.py` |
| Config/settings | `Kidback/src/kidback/core/config.py` |
| OpenAPI docs (runtime) | `http://localhost:8000/docs` |

Moduly: auth, users, organizations, offers, variants, bookings, payments, invoices, attendance, waitlist, messages

WAZNE: ZAWSZE czytaj `schemas.py` PRZED tworzeniem TypeScript typow. Nie zgaduj ksztaltu odpowiedzi.

## Backend module pattern
Kazdy modul w `Kidback/src/kidback/<module>/`:

| Plik | Rola |
|------|------|
| `models.py` | SQLAlchemy ORM (UUID PK, TimestampMixin: created_at/updated_at UTC), enumy jako StrEnum |
| `schemas.py` | Pydantic v2: `XyzCreateRequest`, `XyzUpdateRequest`, `XyzResponse` (ConfigDict from_attributes=True) |
| `router.py` | FastAPI endpoints — org_router (auth+RBAC) i/lub public_router (no auth) |
| `service.py` | Business logic (async, raises AppError subclasses) |
| `repo.py` | Database queries (AsyncSession) |
| `deps.py` | FastAPI Depends — auth, org context (opcjonalny) |

## Error format
Wszystkie bledy z backendu:
```json
{"error": "<code>", "message": "<polish text>"}
```
HTTP: 400 (validation), 401 (unauthorized), 403 (forbidden), 404 (not_found), 409 (conflict/no_capacity), 429 (rate_limited)

## Frontend API pattern (docelowy)
- API client: `Kidfront/src/lib/api/client.ts` — axios + `NEXT_PUBLIC_API_URL` + auth interceptor
- Service modules: `Kidfront/src/lib/api/<module>.ts` (auth.ts, offers.ts, bookings.ts...)
- TS types: `Kidfront/src/types/` — mirror Pydantic schemas z backendu
- State: `Kidfront/src/stores/` — Zustand (canonical location, NIE src/lib/store/)
- Hooks: `Kidfront/src/hooks/` — custom hooks

## Laczenie strony z API — step by step
1. Otworz backend `<module>/router.py` — endpoint, method, path, query params, auth deps
2. Otworz backend `<module>/schemas.py` — dokladny ksztalt request i response
3. Utworz/zaktualizuj TS typy w `Kidfront/src/types/` mirrorujace Pydantic response
4. Napisz service function w `Kidfront/src/lib/api/<module>.ts`
5. Wywolaj z komponentu
6. Obsluz errory: 401->refresh/login, 403->denied, 409->conflict toast, inne->generic toast

WAZNE:
- NIE wymyslaj ksztaltu odpowiedzi — zawsze czytaj schemas.py
- NIE tworz plikow "na zapas"
- Sprawdz czy frontend store fields maja odpowiedniki w backend schemas — jesli nie, backend moze wymagac rozszerzenia
- Po podpieciu endpointu do frontendu — ZAWSZE zaktualizuj tabele statusu integracji w `README.md` (sekcja "Status integracji API → Frontend")

## Auth integration
- Register: POST `/api/v1/auth/register` body `{email?, phone?, password, role}` -> `{user, tokens: {access_token, refresh_token, token_type}}`
- Login: POST `/api/v1/auth/login` body `{email, password}` -> j.w.
- Refresh: POST `/api/v1/auth/refresh` body `{refresh_token}` -> j.w.
- Logout: POST `/api/v1/auth/logout` body `{refresh_token}` -> 204
- Me: GET `/api/v1/auth/me` -> `UserResponse`
- OTP: POST `/api/v1/auth/otp/request` + `/otp/verify`
- Kazdy auth request: header `Authorization: Bearer <access_token>`
- Na 401: sprobuj refresh, jesli fail -> redirect login
- UserRole enum: PARENT, ORGANIZER

## Known mismatches backend<->frontend
- **OfferCategory**: Backend: EDU, SPORT, ART (3). Frontend store: 7 kategorii z subcategories. Trzeba wyrownac.
- **Offer fields**: Frontend `new-offer.ts` ma subjects/materials/amenities/learningGoals/parentPresence/whatToBring/searchTags — backend `OfferCreateRequest` ma title/description/images_json/category/age_min/age_max/tags_json. Te pola moga wymagac rozszerzenia backend schemas.
- **Onboarding**: Frontend wizard (brand+address+verification) vs backend `OrgCreateRequest` (name+type+nip). Wiele pol frontendu (logo, IBAN, address) nie ma odpowiednikow w backend. Lokalizacja to osobny endpoint.
- **Duplikaty frontend**: HeroSection.tsx/hero-section.tsx, HowItWorks.tsx/how-it-works.tsx, src/stores/onboarding.ts/src/lib/store/onboarding.ts

## Conventions
- Polski: user-facing strings, error messages. Angielski: kod, komentarze, commity
- Branch: `mz/<feature-name>`
- Submodule = osobne git repo — commituj w odpowiednim
- Paginacja: query `limit`+`offset`, response `{items, total, limit, offset}`
- Idempotency: header `Idempotency-Key` (opcjonalny, dla POST seat-holds, payments, refunds)
- Pliki: presigned PUT URL -> upload do S3/MinIO -> confirm endpoint
