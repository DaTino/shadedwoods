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

No `backend/.env` file is required for the first run; Compose sets `DATABASE_URL`, `REDIS_URL`, and a dev `SECRET_KEY`. That setup is for development only; to put the woods on the internet, see [docs/hosting.md](docs/hosting.md).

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
5. You arrive as a shade with a one-visit name, in a small wooden boat pulled up somewhere on the island's shore. Other visitors' boats lie along the beaches while they're here, and leave when they do. The woods are 2.5D and you roam them freely: W/S walk, A/D turn, Q/E sidestep, Shift run, drag (or R/F) to look up at the sky, Tab for the map; the small compass points north (the top of the map). Walking into a clearing's glade joins it: others see you, and you see the last few things said. Press Space to sit down there (or Enter to sit and start typing): the view settles on everyone gathered round the fire, with the chat, who's there and the clearing's game beside it. Esc, or walking, stands you up; walking out of the glade leaves it. Click a shade's name to block or report it. Out on the paths you carry a lantern: raised (as you start), you and anyone else with theirs raised see each other through the trees, named; lower it (L, or the Lantern button) and nobody sees you up close, nor you them, for at least ten seconds before you can raise it again. Everyone else is a faint light in the distance. You can't type out there, but Enter opens a few set greetings (a wave, good evening, over here, follow me, an invitation to the nearest clearing you know, safe wandering): pick one with its number and keep walking. Forty-five small games wait in the woods' places (in the clearings, at the minor places, on the beaches and bridges, on the knoll, by your boat): press Space when the prompt appears (each game shows its controls first; click or Space to begin), and J opens your journal (empty at first: a game gets its page once you've found it). Your map remembers what you've explored today, on this device, for your account only. Some only open after dark. Open another tab and log in with another account to see presence and chat (each tab is its own session; refreshing keeps you logged in).

Other views, kept for the record or for trying things without a server:

- `/classic`: the first clearing view (painted rooms, hop between neighbours). Signed in.
- `/prototype/woods`: the woods offline, with simulated spirits and any seed (`?seed=…`). Each day's woods grow nine clearings from a pool of twenty-two; `?visit=clearing_14` starts you in any one of them, at midnight. No login.
- `/prototype/paths`: the 2D lantern map of the same woods. No login.
- `/prototype/arcade`: every game in the woods in one place, to playtest. Inset-screen games open right there; games played out in the woods open the offline woods at their spot (by night, if they need the dark). Practice scores are kept apart from your real journal. No login.
- `/prototype/sounds`: every sound the games make, to listen to and tune. No login.

## Room art

The painted rooms are kept: the login page uses them, and so does the classic view. Full-size PNG masters live in `art/rooms/`; the app serves compressed WebP copies from `frontend/public/rooms/`. See `frontend/public/rooms/README.md` to add or replace a room image.

## Project docs

- `shaded_woods_project_description.md` — Concept and design
- `shaded_woods_boundaries.md` — Service boundaries
- `shaded_woods_c4.md` — C4 context and containers
- `mvp_plan.md` — MVP implementation plan
- `shaded_woods_paths_design.md` — The woods between the clearings: the 2.5D woods (the main view), the travel protocol, the sky, and the prototypes
- `shaded_woods_minigames.md` — The sixteen small games in the woods: their designs, and how each was built
- `shaded_woods_atlas.md` — The reference list: major landmarks, minor landmarks and games, which games are found where, and what adding each one involves
- `shaded_woods_more_games.md` — Games 17 to 45, one for every place that had none: their designs, and how each was built
- `shaded_woods_clearing_ideas.md` — Twenty clearing ideas (name, line and look): thirteen built into the pool, seven kept for later
