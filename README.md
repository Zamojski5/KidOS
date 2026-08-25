# KidOS

[![E2E](https://github.com/Zamojski5/KidOS/actions/workflows/e2e.yml/badge.svg?branch=mz%2Fb2c)](https://github.com/Zamojski5/KidOS/actions/workflows/e2e.yml)
[![Frontend CI](https://github.com/Zamojski5/kiddosy-frontend/actions/workflows/ci.yml/badge.svg?branch=mz%2Fb2c)](https://github.com/Zamojski5/kiddosy-frontend/actions/workflows/ci.yml)
[![Backend CI](https://github.com/Zamojski5/kiddosy-backend/actions/workflows/ci.yml/badge.svg?branch=mz%2Fb2c)](https://github.com/Zamojski5/kiddosy-backend/actions/workflows/ci.yml)

KidOS is a marketplace and booking platform for children's activities. Parents
can discover activities, manage child profiles and reservations, while
organizers manage offers, schedules, staff, payments and day-to-day operations.

This repository ties the frontend and backend together and owns the full-system
Playwright suite.

## Product scope

### Parent experience

- activity discovery with list, map and filters;
- child profiles, favorites and personal schedules;
- bookings, enrollments, installments and cancellations;
- availability, age and capacity validation;
- waitlist flows when an activity is full.

### Organizer experience

- organization onboarding and verification;
- offer builder with variants, recurring sessions and pricing;
- locations, rooms, resources and staff management;
- bookings, attendance, finance and analytics views;
- role-aware access for reception, instructors and location managers.

### Platform operations

- admin views for users, organizations, offers, imports, audit and finance;
- asynchronous jobs with Redis and ARQ;
- Stripe checkout and webhook processing;
- S3-compatible media storage;
- API, unit, integration and browser-level tests.

## Architecture

```mermaid
flowchart LR
    Parent[Parent] --> Web[Next.js frontend]
    Organizer[Organizer] --> Web
    Admin[Platform admin] --> Web
    Web --> API[FastAPI API]
    API --> DB[(PostgreSQL)]
    API --> Redis[(Redis)]
    Redis --> Worker[ARQ worker]
    API --> Storage[S3-compatible storage]
    API --> Stripe[Stripe]
    E2E[Playwright E2E] --> Web
    E2E --> API
```

| Part                                                                  | Stack                                                             |
| --------------------------------------------------------------------- | ----------------------------------------------------------------- |
| [Frontend](https://github.com/Zamojski5/kiddosy-frontend/tree/mz/b2c) | Next.js 15, React 19, TypeScript, Tailwind CSS, Zustand, Radix UI |
| [Backend](https://github.com/Zamojski5/kiddosy-backend/tree/mz/b2c)   | FastAPI, SQLAlchemy async, PostgreSQL 18, Redis, ARQ, Alembic     |
| Payments and storage                                                  | Stripe, boto3, S3-compatible storage                              |
| Quality                                                               | pytest, Vitest, Playwright, Ruff, mypy, ESLint, Prettier          |

The application code lives in two public submodules:

```text
KidOS/
├── Kidfront/   # Next.js application
├── Kidback/    # FastAPI application and workers
└── e2e/        # full-system Playwright scenarios
```

## My contribution

KidOS is a collaborative project, not a solo build. My work has focused mainly
on the parent-facing B2C flows and the integration between the frontend and the
API, including:

- child profile management;
- favorites and parent dashboard data;
- children's schedules and reservations;
- connecting UI states to real backend endpoints;
- integration checks and public repository maintenance.

Other product and engineering work was shared with Hubert Osypowicz. The commit
history remains the source of truth for individual changes.

## Engineering notes

- The backend uses async SQLAlchemy repositories and services with strict mypy.
- Alembic owns database migrations; tests use real PostgreSQL instead of an
  in-memory substitute.
- Redis supports rate limiting, queues and background jobs.
- The frontend uses strict TypeScript and separates API clients, domain types,
  stores and UI components.
- E2E runs a real backend and production frontend build against isolated
  PostgreSQL, Redis and S3-compatible services.
- Payment tests use an explicit E2E adapter. Production Stripe webhooks and
  domain logic stay separate from the test checkout screen.

## Quick start

Requirements:

- Docker with Docker Compose;
- Python 3.13+ and [uv](https://docs.astral.sh/uv/);
- Node.js 22+ and npm.

```bash
git clone --recurse-submodules https://github.com/Zamojski5/KidOS.git
cd KidOS
make setup
make run
```

The frontend starts on `http://localhost:3000` and the API documentation is
available at `http://localhost:8000/docs`.

## Validation

Run the projects separately:

```bash
cd Kidback
make check

cd ../Kidfront
npm run format:check
npm run typecheck
npm run lint
npm run test:run
npm run build
```

Run the full system suite from the root:

```bash
make e2e
```

The browser suite covers organizer-to-parent booking, checkout outcomes,
capacity races, waitlists, roles, filtering, responsive layouts and operational
views. See [e2e/README.md](e2e/README.md) for the complete scenario list.

## Status

KidOS is an active alpha and a public engineering snapshot. It demonstrates the
implemented product flows and technical decisions; it is not presented here as
a completed production launch.
