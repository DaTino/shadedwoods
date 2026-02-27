# Shaded Woods --- Project Overview for AI-Assisted Development

## Concept Summary

**Shaded Woods** is an ambient, anonymous, place-based social
experience.

Users enter the system as ephemeral "shades" and explore a network of
small wooded clearings. Each clearing acts as a local chat room. There
is no global feed, no upvote system, no trending algorithm, and no
follower graph.

The design goal is to create a shared online space that: - Preserves
diversity of thought - Avoids algorithmic echo chambers - Allows broad
topic freedom - Prevents predatory or industrialized behaviors (spam,
sex pests, persistent targeting)

This is not a traditional social media platform. It is closer to a
wandering public commons or salon.

------------------------------------------------------------------------

## Core Design Principles

### 1. Locality Over Virality

-   Conversations are room-local.
-   No global ranking, no trending, no amplification mechanics.
-   Discovery occurs through wandering between clearings.

### 2. Behavior Moderation, Not Belief Moderation

The system does not moderate viewpoints or ideology. It moderates
behavioral tactics:

-   Spam / industrialized attention
-   Sexual harassment / unsolicited sexual targeting
-   Persistent stalking across rooms
-   Repeated non-reciprocal targeting

Moderation is focused on conduct patterns, not opinions.

### 3. "Fog" Sequestration Model

Instead of immediate bans, problematic users are placed into
reduced-reach states:

-   Their messages reach fewer users.
-   They are routed into restricted clearings.
-   Friction (cooldowns, movement limits) increases.

This preserves freedom while collapsing abusive reach.

### 4. Ephemeral by Default

-   Presence and room membership are short-lived (Redis).
-   Chat is not globally stored.
-   Durable storage is limited to:
    -   Accounts
    -   Enforcement history
    -   Reports
    -   Minimal encounter outcomes

------------------------------------------------------------------------

## Experience Model

### Environment

-   The "world" is a graph of wooded clearings.
-   Users move between adjacent nodes (point-and-click style).
-   Each clearing has:
    -   A background scene (moody, ambient art)
    -   Exit points
    -   A small bounded population (e.g., 6--20 users)

### Identity

-   Users authenticate with real accounts.
-   Each session generates an ephemeral `shade_id`.
-   No persistent public identity across sessions.

### Chat Model

-   AIM-style local chat panel.
-   No upvotes or scoring.
-   No global feed.
-   No public follower system.

### Encounters (Minigame Layer)

Occasionally, historical figures appear in a clearing.

Encounters: - Are short (4--6 turns) - Use structured dialogue options -
Are constrained and safety-checked - Produce small cosmetic/lore
outcomes

Encounters are local, not globally broadcast.

------------------------------------------------------------------------

## Architectural Overview

Major Components:

-   Web Client (scene renderer + chat overlay)
-   API Gateway (auth + REST endpoints)
-   WebSocket Gateway (realtime routing)
-   World Service (map graph + movement validation)
-   Chat Service (room-local message distribution)
-   Moderation & Trust Service (behavior scoring + fog routing)
-   Encounter Service (minigame state + LLM calls)
-   Redis (ephemeral state + pubsub)
-   Postgres (durable minimal records)
-   CDN (assets)

Realtime routing is room-scoped. Moderation decisions are centralized in
Moderation & Trust. World topology is owned exclusively by World
Service.

------------------------------------------------------------------------

## Trust Ladder Concept

Users progress through trust states:

-   New Shade:
    -   Strict rate limits
    -   No links
    -   No direct whisper mechanics
    -   Limited room hopping
-   Known Shade:
    -   Relaxed rate limits
    -   Slightly broader mobility
-   Old Growth:
    -   Minimal friction
    -   Still no amplification mechanics

Trust decays based on behavior patterns.

------------------------------------------------------------------------

## Non-Goals

-   No algorithmic ranking of speech
-   No virality mechanics
-   No "karma" system
-   No public social graph
-   No identity-based status signaling

------------------------------------------------------------------------

## Safety Philosophy

The system aims to: - Preserve open discourse - Allow minor trolling and
disagreement - Prevent predation and industrialized manipulation - Avoid
ideological sorting

Moderation operates invisibly where possible and structurally rather
than editorially.

------------------------------------------------------------------------

## Implementation Guidance for AI Coding Tool

When generating code or suggesting architecture:

1.  Preserve strict separation of concerns between services.
2.  Avoid introducing global ranking or feed mechanics.
3.  Ensure moderation logic remains behavior-based.
4.  Keep durable data minimal and privacy-forward.
5.  Keep room-level locality as the fundamental interaction unit.
6.  Treat "Fog" routing as a first-class moderation primitive.

The system should remain modular, scalable, and aligned with the
philosophical constraints above.
