# Shaded Woods Social Space — C4 Overview (Context + Container)

> Concept: anonymous “shades” wander a moody forest of small clearings (rooms) and chat locally. No global feed, no upvotes. Optional short historical-figure encounters (minigames). Moderation focuses on behavior (spam, sex pests, persistent targeting) via friction + “Fog” sequestration.

---

## C4 Level 1 — System Context

### System goals
- **Ambient, anonymous, local** conversation (place-based)
- **No algorithmic amplification** (avoid echo-chamber gravity)
- **Strong anti-abuse** (spam + sexual harassment/solicitation + stalking/persistence)
- **Privacy-forward** (minimal durable chat retention)

### Key external actors and systems
- **End User (Shade)**: joins the woods, moves between clearings, chats, encounters NPCs
- **Moderator/Admin**: reviews reports, tunes thresholds, handles appeals/escalations
- **Identity Provider (IdP)**: OAuth/email login (e.g., Google/Microsoft, etc.)
- **LLM Provider**: generates encounter dialogue/options; may also assist moderation classification
- **Asset CDN/Storage**: serves backgrounds, overlays, audio loops

### Context diagram (Mermaid)

```mermaid
flowchart LR
  user[End User\n(Shade)] -->|Explore + chat| system((Shaded Woods Social Space))
  mod[Moderator/Admin] -->|Review + tune| system
  system -->|Auth| idp[Identity Provider\nOAuth/Email]
  system -->|NPC + Safety prompts| llm[LLM Provider]
  system -->|Serve art/audio| cdn[CDN + Object Storage]
```

---

## C4 Level 2 — Container Diagram

### Containers (major deployable building blocks)

1. **Web Client (Browser App)**
   - Scene renderer (point-and-click rooms, fog overlays)
   - Chat overlay (AIM-like)
   - Presence HUD (nearby shades)
   - Encounter UI (short turn-limited minigame)

2. **API Gateway (HTTP)**
   - Auth endpoints (login, session tokens)
   - Report/block endpoints
   - Scene fallback fetch, config, feature flags
   - Routes to internal services

3. **WebSocket Gateway (Realtime)**
   - Maintains realtime connections
   - Handles join/leave/move/chat
   - Enforces immediate mechanical limits (burst, hop-rate)
   - Applies routing state (NORMAL vs FOG)

4. **World Service**
   - Owns map graph (rooms/exits/biomes)
   - Spawn + balancing (room capacity)
   - Anti-targeting movement rules

5. **Chat Service**
   - Accepts chat events
   - Formats + applies lightweight rules
   - Requests moderation/trust decisions
   - Publishes to room channels

6. **Moderation & Trust Service**
   - Behavior score + trust ladder
   - “Fog” sequestration decisions
   - Throttles/separations/feature gating

7. **Encounter Service**
   - Spawns historical-figure encounters
   - Runs encounter state machine (turn-limited)
   - Calls LLM with constraints + safety checks

8. **Redis (Ephemeral Realtime Store)**
   - Room membership, presence, pubsub fanout
   - Rate-limit counters, short TTL buffers
   - Enforcement flags (fog/throttle) for fast checks

9. **Postgres (Durable Store)**
   - Accounts, enforcement history, reports/outcomes
   - Minimal analytics/event summaries (privacy-forward)

10. **CDN + Object Storage**
   - Background art, overlays, ambient audio

### Container diagram (Mermaid)

```mermaid
flowchart TB
  subgraph Client
    C[Web Client\n(Browser)]
  end

  subgraph Edge
    API[API Gateway\n(HTTP/REST)]
    WS[WebSocket Gateway\n(Realtime)]
  end

  subgraph Core Services
    W[World Service]
    CH[Chat Service]
    MT[Moderation & Trust\n(Fog + Friction)]
    EN[Encounter Service]
  end

  subgraph Data
    R[(Redis\nEphemeral + PubSub)]
    P[(Postgres\nDurable)]
    CDN[CDN + Object Storage]
  end

  subgraph External
    IDP[Identity Provider]
    LLM[LLM Provider]
  end

  C -->|HTTPS| API
  C -->|WebSocket| WS
  C -->|Assets| CDN

  API -->|Auth| IDP
  API --> W
  API --> MT
  API --> P

  WS <--> R
  WS --> CH
  WS --> W
  WS --> MT
  WS --> EN

  CH --> MT
  CH --> R
  CH --> P

  W --> R

  EN --> LLM
  EN --> MT
  EN --> R
  EN --> P
```

---

## Notes on “No Echo Chambers” by design
- No global feed, no upvotes, no trending.
- Local room chat with bounded size, randomized/controlled mixing.
- Moderation actions based on **behavior patterns**, not viewpoint.
- “Fog” collapses reach for abusers without creating ideological sorting.

---

## Suggested trust ladder (conceptual)
- **New Shade**: tight rate limits, no links, no whispers/DMs, limited hop rate
- **Known Shade**: slightly relaxed limits, broader roam
- **Old Growth**: more freedom (still no global amplification), fewer frictions

---

## Safety posture (conceptual)
- Fast mechanical limits at the edge (WS gateway)
- Policy decisions in Moderation & Trust
- Sequestration via Fog, plus separation mechanics to prevent persistent targeting
