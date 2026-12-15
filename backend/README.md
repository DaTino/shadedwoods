# Shaded Woods — backend

FastAPI app: REST auth under `/api/v1`, realtime WebSocket gateway at `/ws`. See the root `README.md` for running the whole stack.

## Setup (uv)

```bash
uv sync                      # creates .venv with runtime + dev deps from uv.lock
cp .env.example .env         # then set SECRET_KEY etc.
uv run uvicorn app.main:app --reload --port 8000
```

Dependencies are declared in `pyproject.toml` and locked in `uv.lock`. `requirements.txt` is generated from the lock for the Docker image; regenerate it after changing deps:

```bash
uv export --no-hashes --no-dev --no-emit-project --format requirements-txt -o requirements.txt
```

## Tests

Tests need Postgres and Redis running (e.g. `docker compose up -d db redis` from the repo root). They use a separate database (`shaded_woods_test`, created automatically) and Redis DB 15, so dev data is untouched. Override with `TEST_DATABASE_URL` / `TEST_REDIS_URL`.

```bash
uv run pytest
```

## Accounts and invites

With `INVITE_CODE` set, accounts are made only through `POST /api/v1/auth/signup` (`{email, password, invite}`), and `/login` gives the same answer whether or not an email has an account. Without it (local development), the first login with a new email creates the account. `GET /api/v1/auth/entry` tells the gate which it is. Tries are limited per email and per visitor address (`app/services/attempts.py`).

`APP_ENV=production` (set by the root `Dockerfile`) makes the app refuse to start without a real `SECRET_KEY` and `INVITE_CODE`, and turns off `/docs`. `STATIC_DIR` is the built page to serve beside the API. See `docs/hosting.md`.

## WebSocket protocol

Connect to `/ws`. The first message must be `auth` (the token goes there and not in the address, because addresses end up in logs). Anything else, or a bad token, gets an `error` (`code: "unauthorized"`) and close code **4401**; clients should send the user back to login rather than reconnect. A connection that says nothing for 10 seconds is closed with 4408.

Client → server:

| type      | fields       |
|-----------|--------------|
| `auth`    | `token` (first, once) |
| `join`    | —            |
| `move`    | `to_room_id` |
| `say`     | `text`       |
| `block`   | `shade_id`   |
| `unblock` | `shade_id`   |

Server → client:

| type              | fields |
|-------------------|--------|
| `room_snapshot`   | `room_id`, `room_name`, `exits[{direction, to_room_id, to_room_name}]`, `presence[{shade_id, name}]`, `recent_messages[]`, `my_shade_id`, `my_name`, `move_cooldown_seconds` |
| `presence_update` | `presence[{shade_id, name}]` (arrival order) |
| `message`         | `id`, `shade_id`, `name`, `text`, `ts` |
| `blocked` / `unblocked` | `shade_id` (confirms a `block` / `unblock`) |
| `error`           | `message`, optional `code` (`move_too_fast`, `move_blocked`, `rate_limited`, `message_rejected`, `woods_full`, `unauthorized`, `block_failed` — the last also carries `shade_id`) |

Each connection gets a fresh ephemeral `shade_id` and generated name (e.g. "Pale Moth"); neither is stored durably or shown alongside the account.

## Blocking and reporting

The gateway binds each shade to its account in Redis (`shade_account:{shade_id}`, server-only, never sent to clients). The binding is refreshed with presence and lingers 200 s after disconnect, matching the chat buffer, so a shade can still be acted on after it walks off.

- **Block** (`block` over the WebSocket): the blocked person's messages, live and in `recent_messages`, stop reaching this connection. The block is held by account, so it still applies if they reconnect under a new shade. It lives only as long as the blocker's connection (clients re-send their blocks after reconnecting) and is never stored. The blocked shade isn't told and still appears in presence. Out on the road the two of them stop seeing each other altogether, both ways (see below).
- **Report** (`POST /api/v1/reports`, Bearer auth): body `{shade_id, room_id, reason}`, where `reason` is a conduct category: `spam`, `sexual`, `harassment`, `following` or `threats`. The reporter must have a shade in `room_id`, or, with `room_id` `"road"`, have met the reported shade close by on the road in the last 10 minutes (no excerpt then: nothing but set greetings is said out there). The `reports` table stores only the reporter and reported account ids, room, reason, timestamp, and an excerpt of the reported shade's own recent lines in that room (up to 10, `{text, ts}`). Returns `201 {id, created_at}`, or `200` with the earlier report if the same person reported the same account in the last 10 minutes. Errors: `401` unauthenticated, `400` reporting yourself, `404` shade gone or never here, `409` reporter not in that clearing, `422` unknown reason, `429` over 10 reports per hour.

## The road (woods clients)

Out of the clearings, raised lanterns see each other. `app/ws/road.py` holds the rules; `frontend/src/woods/road.js` mirrors the numbers.

Client → server:

| type | fields | |
|------|--------|---|
| `where` | `x`, `z`, `edge` | Where you're walking, about 5 times a second while on the road (only when you've moved, or every 2 s). `edge`: you're by a glade's mouth. Never answered. The first report of a walk must be reachable from where it began (the glade you left, or your beach) in the time since; after that nobody moves faster than running (a report too far ahead is pulled back). |
| `lantern` | `raised` | Lowering is immediate; raising again waits 10 s. Answered with `lantern`. |
| `greet` | `phrase` (0–5), optional `room_id` | One of the set greetings (0 wave, 1 good morning/afternoon/evening, 2 over here, 3 follow me, 4 come and sit at a clearing, 5 safe wandering), to every raised lantern within 30 units. One every 3 s. Only the invitation (4) names a clearing, and only one of today's. Refused (`greet_refused`, `greet_too_soon`) in a clearing, with your lantern down, or too soon. |

Server → client:

| type | fields |
|------|--------|
| `welcome` | now also `lantern{raised, relight_in}` |
| `lantern` | `raised`, `relight_in` (seconds before a lowered lantern can be raised) |
| `road` | `near[{shade_id, name, x, z}]` (other raised lanterns within 300 units, if yours is raised), `far[{x, z}]` (faint lights: everyone else on the road 34–140 units away, 2.5 s late, jittered ±4, hidden by a glade's mouth, in random order). 5 times a second while there's something to see, and once when there's nothing left. |
| `greeting` | `shade_id`, `name`, `phrase`, optional `room_id`. The client words it; nothing typed is ever said on the road. |

Positions live only in the connection's memory, overwritten each time and dropped when the shade walks into a clearing or leaves: never stored, never logged. A lowered lantern stays lowered through a dropped connection (it's in the resume record). Blocks hide two people from each other on the road both ways.

## Presence

Presence lives in Redis (`app/services/presence_service.py`): a per-room sorted set in arrival order plus a per-shade hash with a 90 s TTL that the gateway refreshes while the socket is open. Shades left behind by a crash expire and are pruned on read, and all presence is cleared on startup (the connection registry is in-process, so no connection survives a restart).
