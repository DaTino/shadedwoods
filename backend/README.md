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

## WebSocket protocol

Connect to `/ws?token=<JWT>`. An invalid or missing token gets an `error` (`code: "unauthorized"`) and close code **4401**; clients should send the user back to login rather than reconnect.

Client → server:

| type   | fields       |
|--------|--------------|
| `join` | —            |
| `move` | `to_room_id` |
| `say`  | `text`       |

Server → client:

| type              | fields |
|-------------------|--------|
| `room_snapshot`   | `room_id`, `room_name`, `exits[{direction, to_room_id, to_room_name}]`, `presence[{shade_id, name}]`, `recent_messages[]`, `my_shade_id`, `my_name`, `move_cooldown_seconds` |
| `presence_update` | `presence[{shade_id, name}]` (arrival order) |
| `message`         | `id`, `shade_id`, `name`, `text`, `ts` |
| `error`           | `message`, optional `code` (`move_too_fast`, `move_blocked`, `rate_limited`, `message_rejected`, `woods_full`, `unauthorized`) |

Each connection gets a fresh ephemeral `shade_id` and generated name (e.g. "Pale Moth"); neither is stored durably or linked to the account.

## Presence

Presence lives in Redis (`app/services/presence_service.py`): a per-room sorted set in arrival order plus a per-shade hash with a 90 s TTL that the gateway refreshes while the socket is open. Shades left behind by a crash expire and are pruned on read, and all presence is cleared on startup (the connection registry is in-process, so no connection survives a restart).
