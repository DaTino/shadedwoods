# Shaded Woods — Service Boundaries & Ownership (High-Level)

This document clarifies **what each service owns**, **what it must not own**, and **what data belongs where**. The intent is to keep the system scalable, privacy-forward, and easier to moderate without drifting into “speech ranking.”

---

## Guiding principles

1. **Locality over virality**
   - Keep chat and discovery room-local by default.

2. **Behavior moderation, not belief moderation**
   - Score *tactics* (spam, harassment, persistence), not viewpoints.

3. **Ephemeral by default**
   - Presence + room state in Redis with TTL.
   - Minimal durable retention (reports/outcomes; limited audit logs).

4. **Separation of concerns**
   - Realtime gateway enforces mechanical limits.
   - Moderation & Trust decides policy/routing.
   - Chat service formats and distributes room-local messages.
   - World service owns map + movement rules.

---

## Boundary map (at a glance)

- **Identity**: API Gateway + Postgres (accounts, sessions)
- **Realtime routing**: WebSocket Gateway + Redis
- **World topology/movement**: World Service (graph + rules)
- **Message handling**: Chat Service
- **Policy**: Moderation & Trust Service
- **NPC minigames**: Encounter Service
- **Durability**: Postgres only for what must be durable
- **Ephemeral**: Redis for presence, fanout, rate limits

---

## Web Client (Browser App)

### Owns
- Rendering + UX (scene layers, clickable exits, chat pane)
- Local input handling (typing, clicks, encounter choices)
- Local cache of the current scene + lightweight history (optional)

### Must NOT own
- Authority over moderation or routing decisions
- Persistent identity mapping (no permanent “who is who” beyond session token)

### Talks to
- API Gateway (HTTPS)
- WebSocket Gateway (WS)
- CDN (assets)

---

## API Gateway (HTTP/REST)

### Owns
- Authentication handshake (via IdP)
- Issuing session tokens + ephemeral persona seed (shade theme/name generator seed)
- Non-realtime endpoints:
  - report/block submission
  - config/feature flags
  - scene fallback fetch (optional)

### Must NOT own
- Room fanout logic
- Deep moderation scoring (delegate to Moderation & Trust)
- World map rules (delegate to World Service)

### Data
- Writes durable user/account records to Postgres
- May cache lightweight config

---

## WebSocket Gateway (Realtime)

### Owns
- Active socket lifecycle (connect, reconnect, heartbeat)
- Attaching session → shade_id (ephemeral persona) for this session
- Mechanical limits (cheap, deterministic):
  - msg burst caps
  - room-hop rate caps
  - per-connection flood control

### Must NOT own
- Long-term policy state (delegate to Moderation & Trust)
- World topology (delegate to World)
- Durable storage (no direct Postgres writes except minimal operational metrics if needed)

### Data
- Reads/writes ephemeral presence state in Redis
- Applies routing state (“Fog”) by consulting Moderation & Trust and/or Redis flags

---

## World Service

### Owns
- Map graph (rooms, exits, biome tags, capacity)
- Spawn rules and balancing
- Movement validation:
  - adjacency checks
  - capacity checks
  - anti-targeting constraints (avoid repeated pairing; prevent follow-room harassment)

### Must NOT own
- Chat moderation policy
- User identity data beyond ephemeral shade_id and coarse trust/routing state

### Data
- Map definitions can live in code/config + cache
- Uses Redis for current occupancy/presence to make placement decisions

---

## Chat Service

### Owns
- Normalizing chat messages (format, length trimming, emoji policy)
- Room-local message distribution (publish to room channel via Redis)
- Lightweight checks before policy evaluation:
  - repeated-message detection
  - forbidden mechanics (links if not allowed)
  - basic lexical filters (optional)

### Must NOT own
- Final policy/routing decisions (delegate to Moderation & Trust)
- World movement logic

### Data
- Optionally maintains a **short TTL chat buffer** per room in Redis
- Persists only what is necessary (e.g., report snapshots, enforcement audit) to Postgres

---

## Moderation & Trust Service (Fog + Friction)

### Owns
- Trust ladder (capabilities gating)
- Behavior scoring (decaying over time)
- Policy decisions:
  - throttle / slow mode
  - fog quarantine routing
  - separation actions (prevent persistent targeting)
  - feature gates (links, whispers, roam speed)

### Must NOT own
- Realtime fanout implementation (Gateway + Redis handle routing)
- Full chat history (avoid becoming a surveillance datastore)
- World map content

### Data
- Durable: enforcement decisions + appeals outcomes (Postgres)
- Ephemeral: current routing flags and counters (Redis)

### Design note: “Fog” is routing, not punishment
- The user can still talk, but reach collapses.
- Most abusers leave when ROI drops.

---

## Encounter Service (Historical Figures)

### Owns
- Encounter spawning rules (per room, per time window)
- Encounter state machine (turn-limited)
- Constrained prompting + response shaping for LLM
- Safety verification on NPC output (and optional user input gating)

### Must NOT own
- General chat moderation (only encounter scope)
- Durable transcript storage by default

### Data
- Stores minimal encounter outcomes (e.g., completion + reward) in Postgres
- Keeps active encounter state in Redis (TTL)

---

## Redis (Ephemeral Store + PubSub)

### Owns
- Nothing “business authoritative,” but is the **fast state substrate** for:
  - room membership sets
  - shade → room mapping
  - pubsub channels for room fanout
  - rate-limit counters
  - fog/throttle flags (short TTL)

### Must NOT be treated as
- Source of truth for accounts or long-term moderation history

---

## Postgres (Durable Store)

### Owns (durable)
- Accounts and auth-linked identity (minimal)
- Enforcement history + outcomes
- Reports + review outcomes
- Minimal analytics events (aggregated where possible)

### Must NOT store by default
- Full chat logs (unless you explicitly decide to with very clear retention + privacy policy)
- Continuous location tracks (avoid creating a social graph)

---

## CDN + Object Storage

### Owns
- Art/audio assets for rooms and ambience
- Versioned assets for client caching

### Must NOT own
- Private user data or tokens

---

## Where “no echo chambers” is enforced structurally

- **No global ranking surfaces** (no upvotes/trending)
- **No follower graph** (or keep it extremely limited)
- **Local conversations** in bounded rooms
- **Randomized mixing** and anti-repeat pairing logic in World Service
- **Moderation by conduct** (Moderation & Trust), not ideology

---

## Practical “what do we keep?” retention defaults

- Presence/location: **TTL minutes** (Redis)
- Room chat buffer: **TTL hours** (Redis) or none
- Reports: store the minimal excerpt needed for review (Postgres)
- Enforcement outcomes: durable (Postgres)
- Encounter transcripts: avoid storing full text; store summary/outcome

---

## Interfaces (high-level)

- WS Gateway ↔ World Service: `spawn`, `move_validate`, `room_snapshot`
- WS Gateway ↔ Chat Service: `say`, `typing`, `message_publish`
- Chat Service ↔ Moderation & Trust: `evaluate_message`, `update_behavior`
- WS Gateway ↔ Moderation & Trust: `get_routing_state`, `enforce_action`
- Encounter Service ↔ LLM: `generate_npc_turn` (structured output)
