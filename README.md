# KidOS — Kiddosy monorepo

Repozytorium agregujące frontend i backend platformy Kiddosy — marketplace i system rezerwacji zajęć dla dzieci.

## Struktura

```
KidOS/
├── Kidfront/   # Next.js 15 frontend (submodule)
├── Kidback/    # FastAPI backend (submodule)
└── README.md
```

| Moduł | Tech stack | Port |
|-------|-----------|------|
| [Kidfront](Kidfront/) | Next.js 15, TypeScript, Tailwind CSS v4, Radix UI, Zustand | 3000 |
| [Kidback](Kidback/) | FastAPI, SQLAlchemy async, PostgreSQL 18, Python 3.13 (uv) | 8000 |

## Szybki start

```bash
# Klonowanie z submodułami
git clone --recurse-submodules <repo-url>

# Jeśli już sklonowane bez submodułów
git submodule update --init --recursive
```

```bash
make setup    # Konfiguracja obu projektów (backend + frontend)
make run      # Odpal wszystko w jednym terminalu (Ctrl+C zamyka wszystko)
```

### Osobno (opcjonalnie)

#### Backend

```bash
cd Kidback
make setup    # Pierwsza konfiguracja (Docker, migracje, env)
make dev      # Serwer API → http://localhost:8000/docs
make worker   # ARQ worker (cron jobs, eventy)
```

#### Frontend

```bash
cd Kidfront
npm install
npm run dev   # → http://localhost:3000
```

## Aktualizacja submodułów

```bash
# Ściągnij najnowsze commity z obu repozytoriów
git submodule update --remote --merge
```

## Status integracji API → Frontend

> Ostatnia aktualizacja: 2026-04-04

Legenda statusów:
- ✅ **Gotowe** — serwis + typy + UI podpięte i działające
- 🔧 **Serwis gotowy** — funkcja API + typy istnieją, ale brak strony/UI
- ❌ **Brak** — nie zaimplementowane w frontend

### Auth (`/auth`) — Bruno: `01_parent/auth/` + `02_organizer/auth/`

| Endpoint | Metoda | Ścieżka API | Frontend serwis | Strona/UI | Status |
|----------|--------|-------------|-----------------|-----------|--------|
| Register | POST | `/auth/register` | `auth.ts → register()` | `/sign-up/register` | ✅ |
| Login | POST | `/auth/login` | `auth.ts → login()` | `/sign-in` | ✅ |
| Refresh tokens | POST | `/auth/refresh` | `auth.ts → refreshTokens()` | auto (interceptor 401) | ✅ |
| Logout | POST | `/auth/logout` | `auth.ts → logout()` | navbar dropdown + sidebar | ✅ |
| Get me | GET | `/auth/me` | `auth.ts → getMe()` | store `refreshUser()` | ✅ |
| Request OTP | POST | `/auth/otp/request` | `auth.ts → requestOTP()` | `/sign-up/verify-phone`, `/sign-up/verify-code`, `/password-reset` | ✅ |
| Verify OTP | POST | `/auth/otp/verify` | `auth.ts → verifyOTP()` | `/sign-up/verify-code` | ✅ |
| Password reset confirm | POST | `/auth/password-reset/confirm` | `auth.ts → confirmPasswordReset()` | `/password-reset/verify` | ✅ |
| Get invitation | GET | `/auth/invitations/{token}` | `auth.ts → getInvitation()` | — | 🔧 |
| Accept invitation | POST | `/auth/invitations/{token}/accept` | `auth.ts → acceptInvitation()` | — | 🔧 |

### Users (`/users`) — Bruno: `01_parent/users/`

| Endpoint | Metoda | Ścieżka API | Frontend serwis | Strona/UI | Status |
|----------|--------|-------------|-----------------|-----------|--------|
| Get profile | GET | `/users/me/profile` | `users.ts → getProfile()` | `/my-account/settings` | ✅ |
| Update profile | PATCH | `/users/me/profile` | `users.ts → updateProfile()` | `/my-account/settings` | ✅ |
| Create child | POST | `/users/me/children` | — | — | ❌ |
| List children | GET | `/users/me/children` | — | — | ❌ |
| Get child | GET | `/users/me/children/{child_id}` | — | — | ❌ |
| Update child | PATCH | `/users/me/children/{child_id}` | — | — | ❌ |
| Delete child | DELETE | `/users/me/children/{child_id}` | — | — | ❌ |

### Organizations (`/organizations`) — Bruno: `02_organizer/organizations/`

| Endpoint | Metoda | Ścieżka API | Frontend serwis | Strona/UI | Status |
|----------|--------|-------------|-----------------|-----------|--------|
| Register org | POST | `/organizations/register` | — | — | ❌ |
| Get my org | GET | `/organizations/me` | — | — | ❌ |
| Update my org | PATCH | `/organizations/me` | — | — | ❌ |
| Submit verification | POST | `/organizations/verification/submit` | — | — | ❌ |
| Invite member | POST | `/organizations/team/invite` | — | — | ❌ |
| Get team | GET | `/organizations/team` | — | — | ❌ |
| Remove member | DELETE | `/organizations/team/{user_id}` | — | — | ❌ |
| Create location | POST | `/organizations/locations` | — | — | ❌ |
| List locations | GET | `/organizations/locations` | — | — | ❌ |
| Update location | PATCH | `/organizations/locations/{location_id}` | — | — | ❌ |
| Create resource | POST | `/organizations/resources` | — | — | ❌ |
| List resources | GET | `/organizations/resources` | — | — | ❌ |
| Update resource | PATCH | `/organizations/resources/{resource_id}` | — | — | ❌ |

### Offers — Bruno: `02_organizer/organizations/offers/` + `03_public/catalog/`

| Endpoint | Metoda | Ścieżka API | Frontend serwis | Strona/UI | Status |
|----------|--------|-------------|-----------------|-----------|--------|
| Create offer | POST | `/org/offers` | — | — | ❌ |
| List org offers | GET | `/org/offers` | — | — | ❌ |
| Get org offer | GET | `/org/offers/{offer_id}` | — | — | ❌ |
| Update offer | PATCH | `/org/offers/{offer_id}` | — | — | ❌ |
| Publish offer | POST | `/org/offers/{offer_id}/publish` | — | — | ❌ |
| Archive offer | POST | `/org/offers/{offer_id}/archive` | — | — | ❌ |
| Image upload URL | POST | `/org/offers/{offer_id}/images/upload-url` | — | — | ❌ |
| Confirm image | POST | `/org/offers/{offer_id}/images/confirm` | — | — | ❌ |
| Delete image | DELETE | `/org/offers/{offer_id}/images/{key}` | — | — | ❌ |
| **Public** list offers | GET | `/offers` | — | — | ❌ |
| **Public** get offer | GET | `/offers/{offer_id}` | — | — | ❌ |

### Variants & Sessions — Bruno: `02_organizer/organizations/variants/` + `03_public/variants/`

| Endpoint | Metoda | Ścieżka API | Frontend serwis | Strona/UI | Status |
|----------|--------|-------------|-----------------|-----------|--------|
| Create variant | POST | `/org/variants` | — | — | ❌ |
| Update variant | PATCH | `/org/variants/{variant_id}` | — | — | ❌ |
| Generate sessions | POST | `/org/class-sessions/generate` | — | — | ❌ |
| Cancel session | POST | `/org/class-sessions/{session_id}/cancel` | — | — | ❌ |
| List sessions | GET | `/org/class-sessions` | — | — | ❌ |
| List session groups | GET | `/org/session-groups` | — | — | ❌ |
| Get session group | GET | `/org/session-groups/{group_id}` | — | — | ❌ |
| Cancel session group | POST | `/org/session-groups/{group_id}/cancel` | — | — | ❌ |
| **Public** get variant | GET | `/variants/{variant_id}` | — | — | ❌ |
| **Public** variant sessions | GET | `/variants/{variant_id}/class-sessions` | — | — | ❌ |
| **Public** session groups | GET | `/variants/{variant_id}/session-groups` | — | — | ❌ |

### Bookings & Enrollments — Bruno: `01_parent/bookings/` + `01_parent/enrollments/` + `02_organizer/.../bookings/`

| Endpoint | Metoda | Ścieżka API | Frontend serwis | Strona/UI | Status |
|----------|--------|-------------|-----------------|-----------|--------|
| Create seat hold | POST | `/seat-holds` | — | — | ❌ |
| List my bookings | GET | `/me/bookings` | — | — | ❌ |
| Get my booking | GET | `/me/bookings/{booking_id}` | — | — | ❌ |
| Cancel my booking | POST | `/me/bookings/{booking_id}/cancel` | — | — | ❌ |
| List my enrollments | GET | `/me/enrollments` | — | — | ❌ |
| Cancel enrollment | POST | `/me/enrollments/{enrollment_id}/cancel` | — | — | ❌ |
| Create manual booking | POST | `/org/manual-bookings` | — | — | ❌ |
| List org bookings | GET | `/org/bookings` | — | — | ❌ |
| List variant enrollments | GET | `/org/variants/{variant_id}/enrollments` | — | — | ❌ |
| Update enrollment | PATCH | `/org/enrollments/{enrollment_id}` | — | — | ❌ |

### Payments & Finance — Bruno: `01_parent/payments/` + `02_organizer/.../finance/`

| Endpoint | Metoda | Ścieżka API | Frontend serwis | Strona/UI | Status |
|----------|--------|-------------|-----------------|-----------|--------|
| Create payment intent | POST | `/payments/intent` | — | — | ❌ |
| Redeem voucher | POST | `/payments/redeem-voucher` | — | — | ❌ |
| Create refund | POST | `/org/refunds` | — | — | ❌ |
| List ledger | GET | `/org/finance/ledger` | — | — | ❌ |
| Issue voucher | POST | `/org/vouchers` | — | — | ❌ |
| List disputes | GET | `/org/finance/disputes` | — | — | ❌ |

### Invoices — Bruno: `02_organizer/.../invoices/`

| Endpoint | Metoda | Ścieżka API | Frontend serwis | Strona/UI | Status |
|----------|--------|-------------|-----------------|-----------|--------|
| Upload URL | POST | `/org/invoices/upload-url` | — | — | ❌ |
| Confirm invoice | POST | `/org/invoices/confirm` | — | — | ❌ |
| List invoices | GET | `/org/invoices` | — | — | ❌ |
| Generate invoice | POST | `/org/invoices/generate` | — | — | ❌ |
| Download URL | GET | `/org/invoices/{invoice_id}/download-url` | — | — | ❌ |

### Attendance — Bruno: `02_organizer/.../attendance/`

| Endpoint | Metoda | Ścieżka API | Frontend serwis | Strona/UI | Status |
|----------|--------|-------------|-----------------|-----------|--------|
| Get attendance | GET | `/org/class-sessions/{session_id}/attendance` | — | — | ❌ |
| Mark attendance | PATCH | `/org/class-sessions/{session_id}/attendance/{child_id}` | — | — | ❌ |
| Instructor schedule | GET | `/org/instructor/schedule` | — | — | ❌ |

### Waitlist — Bruno: `01_parent/waitlist/`

| Endpoint | Metoda | Ścieżka API | Frontend serwis | Strona/UI | Status |
|----------|--------|-------------|-----------------|-----------|--------|
| Join waitlist | POST | `/waitlist` | — | — | ❌ |
| Leave waitlist | DELETE | `/waitlist/{entry_id}` | — | — | ❌ |
| List my waitlist | GET | `/me/waitlist` | — | — | ❌ |

### Pominięte (nie-frontendowe)

| Endpoint | Metoda | Ścieżka API | Powód pominięcia |
|----------|--------|-------------|------------------|
| Health check | GET | `/health` | Infrastruktura |
| Stripe webhook | POST | `/webhooks/stripe` | Server-to-server (Stripe → backend) |
| Messages | — | — | Moduł wymieniony w CLAUDE.md, ale router jeszcze nie istnieje w backendzie |

### Podsumowanie

| Moduł | Łącznie endpointów | ✅ Gotowe | 🔧 Serwis | ❌ Brak |
|-------|-------------------|-----------|-----------|--------|
| Auth | 10 | 8 | 2 | 0 |
| Users | 7 | 2 | 0 | 5 |
| Organizations | 13 | 0 | 0 | 13 |
| Offers | 11 | 0 | 0 | 11 |
| Variants & Sessions | 11 | 0 | 0 | 11 |
| Bookings & Enrollments | 10 | 0 | 0 | 10 |
| Payments & Finance | 6 | 0 | 0 | 6 |
| Invoices | 5 | 0 | 0 | 5 |
| Attendance | 3 | 0 | 0 | 3 |
| Waitlist | 3 | 0 | 0 | 3 |
| **RAZEM** | **79** | **10** | **2** | **67** |

### Frontend — pliki integracji API

```
src/lib/api/
├── client.ts     # axios + interceptor (token, auto-refresh 401)
├── auth.ts       # 10 funkcji (register, login, refresh, logout, me, OTP, password-reset, invitations)
└── users.ts      # 2 funkcje (getProfile, updateProfile)

src/types/
├── auth.ts           # RegisterRequest, LoginRequest, UserResponse, LoginResponse, TokenResponse, ApiError...
├── user.ts           # ProfileResponse, ProfileUpdateRequest
└── organization.ts   # OrgRole, OrgInvitationInfoResponse, OrgMemberResponse

src/stores/
└── auth.ts       # Zustand: user, profile, login, register, logout, restoreSession, fetchProfile, updateProfile

src/hooks/
└── use-auth.ts   # displayName, initials, roleLabel + all store actions
```

## Licencja

Projekt prywatny.
