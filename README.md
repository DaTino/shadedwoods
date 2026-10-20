# Shaded Woods

Ambient, anonymous, place-based social experience. Users enter as ephemeral "shades" and explore a network of clearings with room-local chat. No global feed, no upvotes, no trending.

## MVP stack

- **Backend:** Python 3.12+, FastAPI, PostgreSQL (async), Redis
- **Frontend:** Vue 3, Vite

## Prerequisites

- Docker + Docker Compose
- (Optional) Python 3.12+ with [uv](https://docs.astral.sh/uv/), and Node.js 18+, if you want to run services without Docker

## Run with Docker Compose (recommended)

```bash
cd shadedwoods
# First time or after changing Dockerfile / compose:
docker compose up --build
```

No `backend/.env` file is required for the first run; Compose sets `DATABASE_URL`, `REDIS_URL`, and a dev `SECRET_KEY`. For production, copy `backend/.env.example` to `backend/.env`, set a strong `SECRET_KEY`, and add `env_file: [./backend/.env]` to the backend service in `docker-compose.yml` (or use secrets).

Services:

- **Backend** (FastAPI): http://localhost:8000
- **Frontend** (Vite dev server): http://localhost:5173
- **Postgres**: port 5432 on host, DB `shaded_woods` (user `postgres`, password `postgres`)
- **Redis**: port 6379 on host

Compose wiring:

- Backend connects to Postgres at `db:5432` and Redis at `redis:6379` via `DATABASE_URL` and `REDIS_URL` set in `docker-compose.yml`.
- Frontend runs Vite dev server and proxies `/api` and `/ws` to the `backend` service using `VITE_BACKEND_ORIGIN` and `VITE_BACKEND_WS_ORIGIN` environment variables.

Stop everything with:

```bash
docker compose down
```

## Run without Docker (optional, for local dev)

### Backend

```bash
docker compose up -d db redis   # or run Postgres + Redis yourself
cd backend
uv sync
cp .env.example .env
# Edit .env: DATABASE_URL, REDIS_URL, SECRET_KEY
uv run uvicorn app.main:app --reload --port 8000
```

(Without uv: create and activate a venv, `pip install -r requirements.txt`, then run `uvicorn` the same way.)

Tables are created on startup. No Alembic for MVP.

Run the tests (needs Postgres + Redis; uses a separate `shaded_woods_test` DB and Redis DB 15):

```bash
cd backend
uv run pytest
```

See `backend/README.md` for the WebSocket protocol and how presence works.

- **API**: http://localhost:8000
- **Docs**: http://localhost:8000/docs
- **Health**: http://localhost:8000/api/v1/health

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Runs at http://localhost:5173. By default, Vite proxies `/api` and `/ws` to `http://localhost:8000`. You can override the backend origin using Vite env variables:

```bash
# in frontend/.env.development
VITE_BACKEND_ORIGIN=http://localhost:8000
VITE_BACKEND_WS_ORIGIN=ws://localhost:8000
```

## First run (either mode)

1. Start PostgreSQL and Redis:
   - With Docker: `docker compose up` (includes Postgres + Redis).
   - Without Docker: run Postgres + Redis locally and set `DATABASE_URL` / `REDIS_URL` in `backend/.env`.
2. Start backend (via Docker or `uvicorn app.main:app --reload --port 8000`).
3. Start frontend (via Docker or `npm run dev`).
4. Open http://localhost:5173 → Login. Use any email and password (first time creates an account).
5. You enter the woods as a shade with a one-visit name. Walk by clicking the glowing paths at the scene's edges, the compass, or arrow keys / WASD; press Enter to chat. Open another tab and log in with another account to see presence and chat (each tab is its own session; refreshing keeps you logged in).

## Room art

Full-size PNG masters live in `art/rooms/`; the app serves compressed WebP copies from `frontend/public/rooms/`. See `frontend/public/rooms/README.md` to add or replace a room image.

## Project docs

- `shaded_woods_project_description.md` — Concept and design
- `shaded_woods_boundaries.md` — Service boundaries
- `shaded_woods_c4.md` — C4 context and containers
- `mvp_plan.md` — MVP implementation plan
- `shaded_woods_paths_design.md` — Exploration: procedurally generated woods between the clearings (prototype at `/prototype/paths`)
