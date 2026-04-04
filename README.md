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

## Licencja

Projekt prywatny.
