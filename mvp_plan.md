# Shaded Woods — MVP Implementation Plan

This document is the single source of truth for implementing the locally run, minimal viable version of Shaded Woods. Follow it phase by phase. Backend: Python (FastAPI). Frontend: Vue 3 + Vite.

---

## 1. Repo and Directory Layout

Single repo with two app roots and shared config at the root:

- **`backend/`** — FastAPI application (Python).
- **`frontend/`** — Vue 3 + Vite application.
- **Root** — `README.md`, `.gitignore`, optional `docker-compose.yml` later for Redis/Postgres, env examples.

---

## 2. Backend (FastAPI) — Directory Structure

Layered structure: **routers** (controllers), **services** (business logic), **models/schemas** (data), **repositories** (optional). No strict MVC; API uses router → service → db/redis.

```
backend/
├── app/
│   ├── __init__.py
│   ├── main.py                 # FastAPI app, lifespan, mount routers
│   ├── core/
│   │   ├── __init__.py
│   │   ├── config.py           # Settings (env, Pydantic)
│   │   └── security.py         # Token/session helpers, password hash if any
│   ├── api/
│   │   ├── __init__.py
│   │   └── v1/
│   │       ├── __init__.py
│   │       ├── router.py       # Aggregates all v1 routes
│   │       ├── auth.py         # Login, logout, session/me
│   │       └── health.py       # Health check (optional)
│   ├── models/                 # SQLAlchemy or similar ORM models
│   │   ├── __init__.py
│   │   └── account.py
│   ├── schemas/                # Pydantic request/response
│   │   ├── __init__.py
│   │   ├── auth.py
│   │   ├── session.py
│   │   └── ws.py               # WS message payloads (optional)
│   ├── services/               # Business logic
│   │   ├── __init__.py
│   │   ├── auth_service.py
│   │   ├── world_service.py
│   │   ├── chat_service.py
│   │   └── moderation_service.py  # Minimal: trust tier + simple checks
│   ├── repositories/           # Data access (optional; can start without)
│   │   ├── __init__.py
│   │   └── account_repository.py
│   ├── db/
│   │   ├── __init__.py
│   │   ├── session.py          # Postgres session/engine
│   │   └── init_db.py          # Create tables (Alembic later)
│   ├── redis_client/
│   │   ├── __init__.py
│   │   └── client.py           # Redis connection, helpers
│   └── ws/
│       ├── __init__.py
│       ├── gateway.py          # WebSocket endpoint, connection lifecycle
│       ├── handlers.py         # Parse incoming WS messages, dispatch to services
│       └── state.py            # In-memory or Redis-backed connection registry
├── tests/
│   ├── __init__.py
│   ├── conftest.py
│   └── api/
├── requirements.txt
├── pyproject.toml or setup.py  # Optional
└── .env.example
```

**TODOs (non-MVP):** `services/moderation_service.py` (Fog, scoring, reports), `api/v1/` (report/block endpoints), `ws/handlers.py` (encounter routing), future `services/encounter_service.py` stub.

---

## 3. Frontend (Vue 3 + Vite) — Directory Structure

```
frontend/
├── public/
│   └── (static assets if any)
├── src/
│   ├── main.js                 # or main.ts
│   ├── App.vue
│   ├── assets/                 # Images, styles imported by components
│   │   ├── (clearing backgrounds, etc.)
│   │   └── styles/
│   │       └── main.css
│   ├── components/
│   │   ├── TheScene.vue        # Clearing background + exits
│   │   ├── ChatPanel.vue       # Message list + input
│   │   ├── PresenceList.vue    # "Who's here"
│   │   └── (optional) AppHeader.vue
│   ├── views/
│   │   ├── LoginView.vue
│   │   └── WoodsView.vue       # Layout: scene + sidebar (presence + chat)
│   ├── composables/
│   │   ├── useAuth.js          # Session check, login redirect, logout
│   │   └── useRealtime.js      # WebSocket connect, send, room/messages/presence state
│   ├── api/
│   │   └── client.js           # Axios or fetch wrapper, base URL, attach token
│   ├── router/
│   │   └── index.js            # Optional: /login, / (woods); or conditional in App.vue
│   └── env.js or config.js     # Base URL for API and WS from env
├── index.html
├── vite.config.js
├── package.json
└── .env.development            # VITE_API_URL, VITE_WS_URL
```

**TODOs:** Encounter UI component, report/block UI, admin views.

---

## 4. Implementation Phases

Execute in order. Complete each step before moving to the next phase.

---

### Phase 1 — Backend Foundation

| Step | Task | Notes |
|------|------|--------|
| 1.1 | **Project bootstrap** | Create `backend/`, `requirements.txt` (fastapi, uvicorn, python-dotenv, sqlalchemy, asyncpg or psycopg2, redis, pydantic-settings). Create `app/main.py` with FastAPI app and a single GET health route. Create `app/core/config.py` (load from env: DATABASE_URL, REDIS_URL, SECRET_KEY, etc.). |
| 1.2 | **Database** | Add `app/db/session.py` (engine and session factory for Postgres). Add `app/models/account.py` (e.g. id, email or idp_sub, created_at). Add `app/db/init_db.py` to create tables on startup or a small script (no Alembic for MVP). Wire `lifespan` in `main.py` to create tables if needed and close connections on shutdown. |
| 1.3 | **Redis** | Add `app/redis_client/client.py` (connection from config, async Redis). Expose a single client used by services and WS. |
| 1.4 | **Auth (minimal)** | Define `app/schemas/auth.py` and `app/schemas/session.py` (login request/response, session info). Implement `app/core/security.py` (e.g. create/verify JWT or session token; no OAuth yet—e.g. email + magic link or simple password for local MVP). Implement `app/services/auth_service.py` (look up or create account, issue token). Add `app/api/v1/auth.py` routes: e.g. POST login, POST logout, GET me (return current user from token). Protect `/me` with a dependency that reads token from header/cookie. Mount `api/v1/router` in `main.py` with prefix `/api/v1`. |
| 1.5 | **World (in-memory graph)** | Define a small graph in config or code (e.g. 5–10 rooms, exits). No DB yet for map. Add `app/services/world_service.py`: `get_room(room_id)`, `get_initial_room()`, `get_exits(room_id)`, `validate_move(from_id, to_id)` (adjacency + capacity). Capacity can come from Redis occupancy later. Add `app/schemas/` for room/exits if desired (or keep internal for now). |
| 1.6 | **Place TODOs** | In `auth_service.py`: "TODO: OAuth/IdP integration." In a future `app/api/v1/reports.py`: "TODO: report/block endpoints." In `app/services/moderation_service.py`: "TODO: behavior scoring, Fog, reports." |

---

### Phase 2 — WebSocket Gateway and Realtime State

| Step | Task | Notes |
|------|------|--------|
| 2.1 | **WS connection lifecycle** | In `app/ws/state.py`, keep a registry of connections (e.g. `connection_id → { shade_id, room_id, ws }`). For single-process MVP, in-memory is fine; add a TODO for Redis-backed state when scaling. In `app/ws/gateway.py`, implement the WebSocket endpoint: on connect, validate token (reuse auth dependency logic), create ephemeral `shade_id`, register in state and in Redis (e.g. `shade_id → room_id`, `room_id → set(shade_ids)`), set TTL. On disconnect, remove from state and Redis. |
| 2.2 | **Join and move** | In `app/ws/handlers.py`, handle messages like `{ "type": "join" }` and `{ "type": "move", "to_room_id": "..." }`. Join: call `world_service.get_initial_room()` (or spawn logic), assign room, update Redis, subscribe to Redis channel `room:{room_id}` for this connection (if using Redis pub/sub for fanout). Move: call `world_service.validate_move`, then update Redis and local state, unsubscribe old channel, subscribe new one. Send back `room_snapshot` (room id, exits, presence) to client. Add mechanical limits: e.g. one move per N seconds per connection (store last move time in connection state). TODO: "delegate to Moderation & Trust for hop rate by trust tier." |
| 2.3 | **Chat and pub/sub** | In `app/services/chat_service.py`: `send_message(shade_id, room_id, body)` — normalize body (trim length), optional simple check (e.g. no links for new users). Get "allow" from minimal `moderation_service` (e.g. trust tier only). Publish to Redis `room:{room_id}` with payload `{ shade_id, text, ts }`. Optionally push to a short TTL list in Redis for late-joiners (TODO if not MVP). In `app/ws/handlers.py`, handle `{ "type": "say", "text": "..." }`: validate room membership, apply burst limit (e.g. last N messages per connection), call `chat_service.send_message`. WS gateway subscribes to `room:{room_id}` and, on message, forwards to all connections in that room (read from Redis set or from local state). Add `app/services/moderation_service.py` with `get_trust_tier(shade_id)` (e.g. new vs known) and `allow_message(shade_id, text)` (e.g. no links for new). TODO: "evaluate_message, behavior scoring, Fog." |
| 2.4 | **Message schema** | Define WS message types in `app/schemas/ws.py` or in docstrings: client sends join, move, say; server sends room_snapshot, presence_update, message, error. Use Pydantic if you want validation in handlers. |

---

### Phase 3 — Frontend Bootstrap and Auth

| Step | Task | Notes |
|------|------|--------|
| 3.1 | **Scaffold Vue app** | Create app with `npm create vite@latest frontend -- --template vue`. Add Vue Router if you want `/login` and `/` (or keep one App.vue with conditional view). Configure `vite.config.js`: proxy `/api` and optionally `/ws` to FastAPI (e.g. `localhost:8000`) so CORS is simple. Add `src/env.js`: read `import.meta.env.VITE_API_URL` (and `VITE_WS_URL` if different). Create `.env.development` with these. |
| 3.2 | **API client** | Add `src/api/client.js`: base URL, interceptors to attach token (from cookie or memory) and handle 401 (redirect to login). Use fetch or axios. |
| 3.3 | **Auth composable and login** | Add `src/composables/useAuth.js`: `session` ref (or null), `checkSession()` calling GET `/api/v1/me`, `login(credentials)`, `logout()`. On load, call `checkSession()`. Add `src/views/LoginView.vue`: form that calls `useAuth().login`, then redirect to woods. Add `src/views/WoodsView.vue`: placeholder (e.g. "You're in the woods"). Router or App.vue: if no session, show LoginView; else show WoodsView. |

---

### Phase 4 — Frontend Realtime and UI

| Step | Task | Notes |
|------|------|--------|
| 4.1 | **Realtime composable** | Add `src/composables/useRealtime.js`: open WebSocket (URL from env), send `join` after connect, expose `room`, `presence`, `messages` (refs), and `sendMove(to_room_id)`, `sendSay(text)`. On message, update refs. Optional: reconnect with backoff, heartbeat. Use only in WoodsView (or a parent that provides state to scene/chat). |
| 4.2 | **Scene component** | Add `src/components/TheScene.vue`: props or inject `room` (id, exits) and `sendMove`. Render background (static image or CSS), render exits as buttons/areas; on click call `sendMove(exit.to_room_id)`. |
| 4.3 | **Presence and chat** | Add `src/components/PresenceList.vue`: display list of current presence (e.g. "Shade" or anonymized labels). Add `src/components/ChatPanel.vue`: input + send button (calls `sendSay`), scrollable list of messages (author + text). Receive `messages` and `sendSay` via props or inject. |
| 4.4 | **Woods view layout** | Compose WoodsView: TheScene (main area), sidebar or panel with PresenceList and ChatPanel. Use `useRealtime()` in WoodsView and pass down (or provide/inject) room, presence, messages, sendMove, sendSay. |
| 4.5 | **Assets** | Add at least one clearing background under `src/assets` or `public`, reference in TheScene. No CDN for MVP. |

---

### Phase 5 — Integration and TODOs

| Step | Task | Notes |
|------|------|--------|
| 5.1 | **End-to-end** | Test: start Postgres and Redis locally, run backend, run frontend; login → see one clearing, move to another, see presence and send/receive chat. Fix CORS/proxy and WS path if needed. |
| 5.2 | **TODOs** | Backend: OAuth, report/block API, full Moderation (scoring, Fog, separation), Encounter Service stub, anti-targeting in World, Redis-backed WS state for scale. Frontend: encounter UI, report/block UI, "Fog" or throttle messaging, admin UI. |
| 5.3 | **README** | Document: backend (Python version, `pip install -r requirements.txt`, set `.env`, run migrations/init_db, `uvicorn app.main:app`), frontend (`npm install`, `npm run dev`), requirement for local Redis and Postgres. |

---

## 5. Backend TODOs (Non-MVP)

| Location | TODO |
|----------|------|
| `app/services/auth_service.py` | OAuth/IdP integration. |
| `app/api/v1/` (e.g. new `reports.py`) | Report/block endpoints. |
| `app/services/moderation_service.py` | evaluate_message, behavior scoring, Fog, reports. |
| `app/ws/handlers.py` | Encounter message routing. |
| New `app/services/encounter_service.py` | Encounter spawn, state machine, LLM. |
| `app/services/world_service.py` | Anti-targeting, spawn balancing, fog clearings. |
| `app/ws/state.py` | Redis-backed connection registry for multi-instance scaling. |

---

## 6. Frontend TODOs (Non-MVP)

| Location | TODO |
|----------|------|
| New component | Encounter UI (minigame panel). |
| New views / API | Report/block UI. |
| WoodsView / composable | "Fog" or throttle messaging to user. |
| New views | Admin/moderator UI. |

---

## 7. Reference: Key Data Flows

- **Login:** User → API Gateway → IdP (or simple auth); Gateway creates/updates account in Postgres, issues session token → client.
- **Enter woods:** Client → WS Gateway (with token) → Gateway creates `shade_id`, stores in Redis → Gateway calls World `spawn` → World returns initial room → Gateway subscribes to `room:{id}` and presence → Client renders clearing and presence.
- **Move:** Client → WS Gateway "move" → Gateway calls World `move_validate` → World checks adjacency, capacity → on success, Gateway updates Redis, unsubscribes old room, subscribes new room → Client updates scene.
- **Chat:** Client → WS Gateway "say" → Gateway checks burst/rate → Chat Service normalizes, calls Moderation `allow_message` → if allowed, Chat publishes to Redis `room:{id}` → Gateway fans out to subscribers → Client displays message.

---

*Document created for implementation. Update this file when the plan changes.*
