# Shaded Woods — The Woods Between (design)

Status: **exploration**, branch `wandering-paths`. A playable prototype lives at `/prototype/paths`
(see [Trying the prototype](#trying-the-prototype)). Nothing in the real app has changed yet.

---

## 1. The idea

Today, clearings are rooms on a 3×3 grid and you hop between neighbours with a button. That works,
but it's static: there's nothing *between* rooms, so there's nothing to explore.

The woods between keeps the grid of clearings, but connects them with **procedurally generated
paths** that wind, cross and fork, with side trails that dead-end at small landmarks, and a
**stream** that splits the woods so you have to find a bridge. You walk the paths by lantern light.
Reaching a clearing takes you into it, where the clearing view works as it does now, minus the
edge-of-scene exits. To move on, you step back out onto the paths.

The woods are **shared and reshuffle daily**: everyone walks the same woods today ("take the left fork
after the stones"), and tomorrow the paths grow differently. The clearings themselves, with their names
and art, never move.

## 2. Decisions so far

| Question | Decision | Why |
|---|---|---|
| How is the in-between shown? | **2D top-down now, 3D later.** Map data is renderer-agnostic world geometry. | 2D is quick to make beautiful, reads junctions and bridges clearly, and works on phones; the 3D POC can later consume the same map. |
| Same woods for everyone? | **Shared, reshuffles daily.** Seed = the date (plus a server secret). | Shared lore and directions, but exploration doesn't go stale. |
| Can you see others on the paths? | **Only as faint distant lights**, fuzzed by the server. | The woods feel inhabited without letting anyone watch where someone went (see §7). |
| First deliverable | **This design + a playable prototype.** | Feel it before touching the app. |

## 3. The experience

- **Leaving a clearing.** "Step back onto the paths" puts you in the glade on the map, with the paths
  that leave it visible around you. You're still *in* the clearing (still in its presence, could step
  back) until you walk past the edge of the glade. That's when you depart.
- **Walking.** Hold a direction (arrows/WASD) and you follow the path through its bends as long as
  you're not pushing back the way you came. At a junction you take the branch that best matches the
  direction you're pressing, or stop if none does. Shift hurries. On touch, or with a mouse, you **tap
  any path you've already seen** and walk there along the shortest route. You can't tap into the
  unknown; exploring is still walking.
- **The lantern.** You see a pool of light around your orb. Ground you've walked stays dimly
  remembered (this is the map), discovered glades stay softly lit, and everything else is black.
  `M` toggles a zoomed-out view of what you've explored.
- **Discoveries.** A clearing's name appears when you first glimpse its glade through the trees.
  Trails end at small landmarks (a standing stone, a mushroom ring, a hollow oak, a shrine, a fallen
  log, an old well) or simply at the water's edge where there's no way across. Bridges and stepping
  stones are announced the first time you see them, and you hear the stream before you see it.
- **Arriving.** Reaching a clearing enters it: today's clearing UI (orbs, chat, block/report),
  without the exit hotspots or compass.
- **Memory.** What you've explored is remembered on your device for that day's woods only, never
  on the server.

## 4. How the woods are generated

`generateWoods(seed)` in `frontend/src/prototype/paths/generator.js` is pure and deterministic (no DOM,
no clock). Each stage draws from its own forked random stream, so tuning one stage doesn't reshuffle
the others.

1. **Clearings.** The 3×3 grid (110-unit cells), each clearing jittered ±14 units, radius 11–14.
2. **Stream.** Runs edge to edge along one internal grid line (randomly vertical or horizontal),
   meandering with two octaves of noise and pushed clear of glades. Because it's a function of the
   along-axis, "which bank is this on?" is one comparison.
3. **Links.** A random **spanning tree** over grid neighbours (so every clearing is reachable),
   plus each spare neighbour pair at 40%, plus diagonals: a 2×2 block gets one diagonal at 30%, or
   **both at 12%**, which cross and make a crossroads.
4. **Main paths.** Winding curves between linked clearings: noise-driven sideways offset tapering to
   straight at the ends, Catmull-Rom smoothed, bent around any glade they'd cut through (always to
   the side they already lean). A path must cross the stream **exactly when its clearings are on
   opposite banks**, roughly head-on (≥35°), and must never meet another path in the water. Up to 8
   tries with less wander each time; an optional link that still fails is dropped (tree links are
   kept).
5. **Connector trails** (2–4) leave one path and wander 35–85 units to another, making most of the
   crossings and loops. They're rejected if they shadow the path they join or cross the stream badly.
6. **Dead-end trails** (3–5) wander 22–45 units into open forest and end at a landmark. If one would
   cross the stream it stops on the bank instead ("the trail ends at the water").
7. **Crossings** anywhere two lines intersect become junctions (ignored inside glades, where paths
   just meet). Junctions closer than 4 units merge.
8. **Graph.** Lines are split at junctions into edges; **bridges** (paths) and **stepping stones**
   (trails) are placed wherever an edge crosses the stream.
9. **Room graph.** For each clearing: which clearings you can walk to without passing through another,
   and the shortest walk. The server uses this to check arrivals (§6).

**Invariants**, tested in `generator.test.js` over 120 seeds and swept over 2,000 during development:
every clearing reaches every other; no path cuts through a glade it doesn't lead to; every stream
crossing has a bridge and is reasonably head-on; no junction sits in the water; dead ends are dead
ends; walking distances are symmetric; generation is deterministic.

**Numbers (200 seeds):** ~36 edges, ~26 nodes, ~4 path crossings; 1–6 footbridges (usually 4) plus
the odd set of stepping stones; ~31 KB of JSON; ~9 ms to generate. Typical clearing-to-clearing walk is ~139 units (**~14 s walking, ~9 s hurrying**). The
90th percentile is ~26 s and the worst is ~54 s (when neighbours aren't directly linked and the route
goes round). See open questions.

## 5. Map data

The server sends the map once per day, cached by seed. World units on a plane: x east, z south.
A 3D view puts this on the ground (y up).

```jsonc
{
  "version": 1,
  "seed": "2026-10-20",
  "size": 330,
  "clearings": [{ "id": "clearing_2", "name": "Fern Hollow", "col": 1, "row": 0, "x": 171.2, "z": 49.8, "r": 12.4,
                  "mouths": [{ "edge": "e3", "angle": 2.61 }] }],
  "stream": { "flow": "east", "width": 6.1, "points": [[-20, 118.3], [-18, 118.9]] },
  "nodes": [{ "id": "j4", "kind": "junction", "x": 151.6, "z": 140.2, "crossing": true },
            { "id": "d1", "kind": "end", "x": 98.1, "z": 201.7, "landmark": "mushrooms" }],
  "edges": [{ "id": "e3", "a": "clearing_2", "b": "j4", "kind": "path", "length": 93.4,
              "points": [[171.2, 49.8], [170.4, 51.2]], "bridges": [{ "s": 61.2, "kind": "bridge" }] }],
  "bridges": [{ "edge": "e3", "x": 160.1, "z": 117.9, "angle": 1.92, "span": 10.1, "kind": "bridge" }],
  "landmarks": [{ "node": "d1", "x": 98.1, "z": 201.7, "kind": "mushrooms" }],
  "roomGraph": { "clearing_2": [{ "to": "clearing_5", "distance": 131.6 }] }
}
```

Trees, ferns and floor texture are **not** in the map. They're decorative, so the client grows them
locally from the seed (`decor.js`) and nobody cares whether platforms agree on them.

The fog is cosmetic. Anyone can read the whole map from the JSON, and that's fine: it reveals
geography, not people.

## 6. How it fits the architecture

Ownership stays as in `shaded_woods_boundaries.md`:

- **World Service** owns the woods: generates the day's map from `HMAC(secret, date)` (so it can't
  be precomputed), caches it, and owns the room graph and travel rules. The production generator
  should live here, in Python. The JS one is the reference to port, and the invariant tests port
  with it.
- **WebSocket Gateway** runs trips (below) and enforces the travel-time floor as a mechanical limit.
- **Moderation & Trust** gets new structural levers (§8).
- **Client** renders and walks the map, and remembers exploration locally.

### Protocol sketch

Replaces `move` (adjacent hop). Everything else (`join`, `say`, `block`, presence) stays.

| Direction | Message | Notes |
|---|---|---|
| HTTP | `GET /api/v1/woods/today` → map JSON | Cacheable by `seed`; also sent in `room_snapshot` as `woods_seed`. |
| C→S | `depart {}` | Sent when you walk past your glade's edge. Server removes you from the room's presence and records `{from, at, seed}`. You're now *on the paths*: in no room. |
| C→S | `where {edge, s}` every ~2 s while travelling | Coarse, for distant lights only. Kept in memory, overwritten, never stored or logged. Optional: without it, no lights. |
| S→C | `wisps [{x, z, a}]` every ~2 s while travelling | Already filtered and fuzzed for *you* (§7). |
| C→S | `arrive {room_id}` | Accepted if `room_id` is in the room graph from `from`, and elapsed ≥ shortest distance ÷ hurry speed (×0.95 slack). Then a normal `room_snapshot`. Rejected → error; client walks you back. |
| C→S | `return {}` | Stepped back into the clearing you departed. |

Edge cases:

- **Reconnect mid-trip.** The trip is forgotten and you spawn in a clearing as today. Exploration
  memory is local, so the map still shows where you've been.
- **Daily rollover mid-trip.** A trip keeps the `seed` it departed under. The server keeps
  yesterday's map for an hour to validate those arrivals; the next departure uses today's woods.
- **Full clearing on arrival.** The arrival is rejected with "The clearing is crowded," and you're
  left at its edge to wait or walk on.

## 7. Safety and privacy

The woods should *help* with the anti-targeting goals, not undermine them.

What gets better:

- **Travel time is a natural hop limit.** The 2 s cooldown becomes "you physically have to walk
  there." Chasing someone across the woods takes as long as walking it, and the server checks.
- **Nobody sees your route.** Others only see you leave a clearing and, later, arrive somewhere.
  With several routes between most clearings, "which way did they go?" has no answer.
- **The woods shift daily**, so habitual routes (and anyone memorising them) reset.
- **No location history.** Trip state is `{from, at, seed}` in memory. Coarse positions for lights
  are overwritten every 2 s and never persisted (in line with "Must NOT store continuous location
  tracks").

Distant lights are the main risk, so the server applies these rules before sending anything (the
prototype simulates the first three in `wisps.js`; the last needs the real server):

- only shades on the paths, never in clearings, and never within 14 units of a glade, so you can't
  see who walked into which clearing
- only between **34 and 140 units** away; lights recede as you approach, so you can't walk up to one
- **delayed ~2.5 s and jittered ±4 units**; uncoloured (orb colours would link a light to a shade in
  a clearing); no stable id between updates
- not sent at all to (or about) fogged shades, and blocked accounts never appear as lights to their
  blocker

Remaining risks to keep an eye on:

- **Departure/arrival timing.** "Pale Moth left Fern Hollow; 14 s later someone arrived in Deep
  Shade" is a weak link when few people are around. Mitigations if needed: don't broadcast presence
  changes instantly (batch every few seconds), and remember that hurry/walk speeds already blur
  timing.
- **Camping a clearing** is no harder than today, but no easier either. Existing block/report apply.

## 8. Moderation hooks (Fog, structurally)

The woods give Moderation & Trust levers that are **structural, not editorial**, matching the
"Fog is routing, not punishment" principle:

- **Fogged shades walk a different woods.** Same clearings, but some bridges are washed out and some
  paths lead to fog clearings. Their map is generated from a different seed. They can still wander
  and talk, but reach collapses.
- **Friction is walking speed.** New Shades can't hurry; Known Shades can; Old Growth walk a little
  faster.
- **Separation.** If one shade keeps arriving wherever another is, paths between them can quietly
  get longer *for the follower* (overgrown trails), with no visible punishment and no confrontation.
- **Room-graph shaping.** Spawn and arrival validation already live in the World Service, so
  balancing or diverting traffic needs no client changes.

## 9. 3D later

The map is already world geometry. A 3D view (building on `poc-3d-forest/`) would:

- extrude edges into path ribbons on a ground plane, stream points into a water channel, and place
  bridge and stepping-stone meshes using `bridges[].angle/span`
- scatter tree models with the same `decor.js` logic (client-side, decorative)
- reuse the same walker (`walker.js`), whose movement is path-constrained and renderer-agnostic, with
  a third-person or first-person camera and the lantern as a point light
- need one addition for hills: a height field (`heights: {resolution, values}`) generated from the seed

Nothing in the protocol or server changes for 3D.

## 10. Open questions (yours to decide)

1. **Pacing.** A typical hop is ~14 s walking, but 1 in 10 takes 26 s or more, up to ~54 s. Is that
   right for a social space? Levers: smaller cells, faster walking, or capping detours by always
   linking direct neighbours on the same bank.
2. **Clearing names before discovery.** Today the name appears when you first glimpse a glade. Should
   names always be known (with the map dark) so people can arrange "meet at Veilwood"?
3. **Spawn.** Always Mossy Clearing (as now), the least crowded clearing, or the woods' edge with a
   walk in?
4. **Distant lights.** Worth the extra server work and the small leak, or launch without them and see
   if the woods feel empty?
5. **What happens to chat while walking?** Proposed: nothing; locality means you hear nothing on
   the paths. An alternative is a short "echo" of the clearing you just left that fades as you walk.
6. **Accessibility.** For screen-reader users, junctions could be presented as choices ("Paths lead
   north-east, south. Take: …"). Worth designing early rather than bolting on.

## 11. Phases

| Phase | Scope | Done when |
|---|---|---|
| 0 (this branch) | Generator, invariant tests, playable prototype, this doc | You've walked it and settled §10 |
| 1 | Port generator to World Service (Python) with the same invariant tests; daily seed; `GET /woods/today` | Server produces the same kind of maps; tests pass |
| 2 | `depart`/`arrive` trips with travel-time validation; path view in the app replacing exits | Walk between clearings in the real app; old `move` removed |
| 3 | Distant lights (`where`/`wisps`), server-side filtering | Lights behave as in §7, with tests for each rule |
| 4 | Moderation levers (§8) | Fogged/friction shades get a different woods |
| 5 | 3D renderer option | Same map, walked in 3D |

## Trying the prototype

```bash
cd frontend
npm run dev
# open http://localhost:5173/prototype/paths            (today's woods)
# or   http://localhost:5173/prototype/paths?seed=anything
npm test                                                # generator + navigation tests
```

No login or backend is needed. The Tools panel lets you change the seed, turn the lantern off to see
the whole map, overlay the path graph, toggle distant lights, and see what the server would be told
on each trip (with the travel-time check). The code is in `frontend/src/prototype/paths/`:

| File | What |
|---|---|
| `generator.js` | The woods: clearings, stream, links, paths, trails, crossings, bridges, room graph |
| `network.js` / `walker.js` | Walking: nearest path, shortest routes, junction choice, enter/leave events |
| `wisps.js` | Simulated travellers + the distant-light rules |
| `decor.js` / `renderer.js` | Trees and the lantern-lit canvas view |
| `PathsPrototype.vue` | The page: input, discoveries, clearing overlay, tools |
