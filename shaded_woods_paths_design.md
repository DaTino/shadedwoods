# Shaded Woods — The Woods Between (design)

Status: **the main view**, branch `wandering-paths`. After login, `/` is the 2.5D, Doom-style
twilight woods (§12), connected to the real server (§13). Also kept (see
[Trying the prototypes](#trying-the-prototypes)):

- `/prototype/woods`: the same woods offline, with simulated spirits.
- `/prototype/paths`: the earlier top-down lantern map, now the 2.5D view's automap.
- `/classic`: the first clearing view (painted rooms, hop between neighbours), for the record.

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
| How is the in-between shown? | ~~2D top-down now, 3D later.~~ **Now: 2.5D first person, Doom-style** (§12). The 2D lantern map stays as the automap. | Revised after the first prototype: the goal is a peaceful place to wander, and being *in* the woods does that better than looking down on them. The renderer-agnostic map made the switch cheap. |
| How do you move? | **Free roam** between the trees; paths are the easy routes, not rails. | Wandering should feel free. Trunks, water and the woods' edge are the only limits. |
| What happens at a clearing? | **Chat happens in the 3D clearing**, around a campfire. No mode switch, no exits. | Clearings are points of interest you may gather at if you wish; walking in or out *is* joining or leaving. |
| Same woods for everyone? | **Shared, reshuffles daily.** Seed = the date (plus a server secret). | Shared lore and directions, but exploration doesn't go stale. |
| Can you see others on the paths? | ~~Only as faint distant lights.~~ **Yes, by lantern** (§13, "The road"): raised lanterns see each other, named, anywhere on the road; a lowered lantern sees no one up close and isn't seen. Everyone else is a faint distant light, fuzzed by the server. Talk out there is a few set greetings. | Revised for the first playtest: friends wanted to see each other on the paths. The lantern keeps it a choice, and both ways, so no one can watch while hidden (see §7). Real conversations stay in the clearings. |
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

1. **Clearings.** The 3×3 grid (150-unit cells; 110 until they were widened to spread the woods out), each clearing jittered ±14 units, radius 11–14.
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
  "size": 450,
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
- **Nobody sees your route unless you let them.** With your lantern lowered, others only see you
  leave a clearing and, later, arrive somewhere. With several routes between most clearings, "which
  way did they go?" has no answer. With it raised (the default since the first playtest, §13 "The
  road"), other raised lanterns can see where you walk, and you them: it's mutual, so nobody can
  watch unseen, and lowering it loses anyone at once (it then takes 10 s to raise again).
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


Phase 5 moved forward: the 2.5D view (§12) is now the primary direction, so the client work in phases 2–3 targets it.

## 12. The 2.5D twilight woods

The vision, restated: **an interesting setting where wandering is peaceful in itself, with points of
interest (the clearings) where people can gather to talk if they want to.** The prototype at
`/prototype/woods` builds that on the same generated map.

**What it's like.** You arrive beside the still pool in Mossy Clearing. A few spirits drift around
it, named and softly glowing, and their words float above them and collect in a small log at the
bottom of the screen. Walk away and the chat fades out. You're in the woods in late autumn: pines
stay dark green, but most trees are rust, amber, crimson or gold, and many are bare. Leaves cover the
ground and the paths. The land rises and falls, and somewhere in the woods there is one larger hill.
Look up and the sky is the real one.

### The land

- **Gentle elevation everywhere** (`terrain.js`): a low rolling height field, about ±1.3 units,
  sampled on a 1-unit grid. The stream runs in its own channel, ponds sit in dished hollows, and
  glades are levelled. Mossy Clearing and Fern Hollow sit in shallow bowls.
- **One hill, Moonrise Knoll.** It goes in the largest open space away from clearings, the stream
  and the edge, 12–14 units high and 50–90 across. The summit is open (a cairn, one bare tree,
  boulders). The air clears as you climb, so from the top you can see out over the woods, and a
  caption reads *the whole sky above, and the woods below*.
- Tests check that the hill stays clear of the clearings, glades are level, the stream is lower than
  its banks, there are no cliffs, and generation is deterministic.

### The island

The woods stand on **an island in one of the Great Lakes** (`woods/shore.js`). There's no edge
where the forest just stops:

- **The coast wanders.** Left to itself, it ranges from deep bays (up to about 27 units into the
  map's square) to long forested points (about 20 units out past it). It never cuts into anything
  on the map: along every bearing the forest reaches at least 10 units past any path, clearing,
  landmark, bridge, the stream or the hill. So the bays come where the woods are empty. Where the
  stream reaches the shore it builds a little forested spit, like a delta, and runs on across the
  beach into the lake.
- **The beaches vary.** Along the coast, runs of sand, shingle (pebbles and stones with some
  boulders) and boulders alternate, about 20 stretches round an island. Beaches are 2.5 to 18 units
  wide: sandy ones wide and gentle, rocky ones narrow and steep. Sand has dune grass at the top,
  the odd driftwood log, wet sand and a lace of foam at the water. Boulder shores are bare rock
  with boulders, some standing out in the shallows, half under the water.
- **The land slopes down to the water.** It starts falling about 10 units back inside the forest,
  then crosses the beach to just above the lake, then a shelf drops away under the water. The
  forest thins out towards the beach and stops short of it.
- **The lake** is one sheet of water out to the horizon. It rises and falls a hand's breadth, so it
  laps up and down the beaches, and it carries the moon's path at night. Its surface sits below the
  deepest ground anywhere inland, so it never shows through the island. On the horizon there's open
  water, a long low line of mainland across part of it, and a few far-off islands.
- **You can walk the beaches** to the water's edge, but not into the lake.
- **You arrive by boat**, somewhere on the shore, and other visitors' boats lie along the beaches
  while they're here (§13).
- Tests check that nothing on the map ends up on a beach or in the lake, that most islands have
  bays, that all three kinds of shore appear in stretches with varied widths, that you can't walk
  into the lake, that the land meets the water without cliffs, and that the stream reaches the lake.

### The real sky

- **Stars where they really are.** The sky is computed for an actual time and place in the Midwest
  (Des Moines by default; Chicago, Minneapolis, St. Louis, Kansas City and Detroit in Tools). It uses
  `astronomy-engine` for the Sun, Moon and planets and the Hipparcos catalogue (5,044 stars to
  magnitude 6, via d3-celestial) for the stars. Star brightness follows magnitude and colour follows
  B−V. Facing south at midnight in December you'll find Orion, Aldebaran and Sirius where they belong.
- **The Moon** is in its real position and phase, with the lit edge turned towards the Sun. It is
  drawn about 10× life size, as paintings do, with earthshine on the dark side. Its light silvers the
  woods and leaves a glade on the water when it's up.
- **Day and night follow the clock.** Sun altitude drives everything: day blue, civil twilight
  purple, then indigo night. Ambient light, fog colour, sight distance, how many stars show (the
  limiting magnitude falls with twilight and moonlight) and the Milky Way all follow from it.
- Tools → Sky: **Live** (the default, real time), **Time-lapse** (a day in four minutes),
  **Dawn / Noon / Dusk / Midnight**, and the place. The current time and moon phase are shown there.
- Data and licences: `twilight/sky/SOURCES.md`. Rebuild the data with
  `node scripts/build_sky_data.mjs <d3-celestial>/data`.

### Clearings as events

The paths are deliberately plain: dark leaf litter, a lantern-less path, your own small light. Each
clearing breaks that up as a discovery with its own light, air, particles and set piece. Doom calls
this sector lighting. Each clearing also has a pair of **gateway markers** where every path enters
it. You know you've arrived before you see the centre.

| Clearing | Set piece | Light and air | Gateway |
|---|---|---|---|
| Mossy Clearing | A still pool in a hollow of moss | Fireflies over the water | Boulders |
| Fern Hollow | Glowing ferns in a sunken hollow ringed by roots | Green motes | Roots |
| Twilight Grove | Two hooded figures waiting at the far end, blue flowers | Violet air, wisps | Hooded figures |
| Stone Circle | Seven standing stones round a small white fire | Sparks rising | Standing stones |
| Deep Shade | A cold blue fire under a vast black yew | Darkest air, blue wisps | Dead trees |
| Bramble Edge | One lantern hanging in a wall of thorns | Rust leaves falling | Brambles |
| Elder Boughhall | A giant golden elder on a floor of fallen gold | Gold leaves falling | Lanterns |
| Veilwood | Trees in rows into the mist, veils, one lantern | Pale mist, motes | Poles (and tree avenues along the paths) |
| Dimwater Reach | A pool with a lantern on the bank, reeds | Lantern light on the water, fireflies | Reeds |

The first time you reach a clearing, its name and a line about it rise on screen, with a flash in
its colour and a swell of its light. The fireside log's prompt changes to match ("Say something by
the pool…", "…among the ferns…", "…by the cold fire…").

Other travellers show up as faint uncoloured lights between distant trees (the §7 rules; only the
offline demo has them so far).

### Minor places

Between the nine clearings and Moonrise Knoll, every day's woods have **6 to 8 minor places**
(`woods/sites.js`), each a different kind. Some stand where trails end. The rest are set in the
emptiest stretches of woods, well off the paths, so wandering away from the paths finds things.
Placement greedily takes the open spot furthest from every clearing, the summit and the places
already placed. Each place keeps a small glade clear of trees, with its own patch of ground. The
first time you come close, its name and a line rise on screen (smaller than a clearing's). After
that its name shows quietly while you're near.

| Place | Line | Notes |
|---|---|---|
| The Standing Stone | furred with moss, and older than the paths | also at trail ends |
| The Mushroom Ring | pale caps in a perfect circle | also at trail ends |
| The Hollow Oak | wide enough to sit inside, out of the wind | also at trail ends |
| The Little Shrine | someone still keeps one candle lit | also at trail ends; a small warm light |
| The Fallen Oak | soft with moss, and full of small lives | also at trail ends |
| The Old Well | still holding water, and the moon in it | also at trail ends |
| The Gate to Nowhere | a stone arch, standing alone | it always turns to face you, so you always walk through it |
| The Lone Chimney | it stands where a cottage was | wall stones in a square round it, crimson creeper |
| The Nameless Stones | three leaning stones, their names worn away | a pale wisp drifts over them |
| The Blank Signpost | its arms have weathered blank; the paths here move | a nod to the daily reshuffle |
| A Quiet Bench | weathered grey, facing nothing in particular | somewhere to stop |
| The Bell Oak | a bell hangs from a bough; no one rings it | |
| The Wishing Tree | tied all over with faded ribbons | other people were here once |
| The Owl's Pine | something up there watches, and does not blink | its eyes glow in the dark |
| The Scarecrow | still keeping a field the woods took back | a patch of dry heath and stalks |
| The Mirror Pool | a small black pool that holds the whole sky | real water (moon glade), fireflies; never on the hill |
| The Left Lantern | someone set it down here, and it is still burning | a warm light you can see through the trees; moths |
| The Birch Ring | seven birches in a circle, white as bone | |

The lit ones (the left lantern, the shrine's candle) take the light slots the clearings leave
free, nearest first, so at night they're lures between the trees.

### The map

Tab opens **the map, drawn on parchment** (`woods/parchment.js`). It's a sheet of aged paper
(mottled, fibrous, folded in four, with singed, deckled edges). It has a ruled frame, a title, the
day it grew, a compass rose and a scale of fifty paces. The woods are drawn on it in sepia ink:

- the island's coast, the lake washed in round it with wave-lines that follow the shore (fainter
  further out, broken here and there), and the beaches stippled: fine dots for sand, pebbles for
  shingle, boulders on the rocky stretches. A compass rose sits out on the water.
- dashed paths and dotted trails, the stream as a blue-grey wash between inked banks with ripples
- plank bridges and stepping stones, ponds, hachures down the hill, and a cairn on the knoll
- every tree as a small drawing (pine, broadleaf, bare branches), standing stones and boulders
- each clearing as a ring of tufts round a fire, lantern or pool, and each minor place as its own
  little drawing in a small clearing of paper
- your walk as faint red dots, and you as a red arrow

All of that is inked once into a hidden layer. **Only what you've explored shows.** Ground within
about 24 units of where you've walked is revealed with soft, ragged edges. Newly explored ground
inks itself in over a second or so when you open the map, as if drawn while you look. Names appear
once you've found the place. What you've explored is kept on your device (localStorage) for that
day's woods only, and a new day starts a fresh sheet. The server never sees it (§7).

**How it's drawn, Doom-style:**

- Rendered with Three.js into a low-resolution buffer (about 160–320 lines, adjustable) and upscaled
  with hard pixels at a whole-number scale, with optional ordered dithering to a smaller palette.
- **Trees, props and spirits are billboards** that turn only around the vertical axis to face you.
  That is what makes it read as 2.5D. You can look up (about 77°, for the stars) and down; the
  billboards stay upright, as in Doom's later engines.
- **Diminishing light, in bands:** sky-driven ambient plus point lights (you, the fires and
  lanterns), fading into the air with distance in visible steps. Fire, lanterns, runes, glowing caps
  and spirits are self-lit pixels that shine through the dark. The ground is shaded by its slope
  against the Moon (or Sun), so the hill and hollows read.
- **Each clearing is a light zone.** Its tint, fog colour and sight distance blend in as you approach.
- A clearing's light burns brighter and reaches further the more spirits are there, so you can tell
  where people are gathered from afar, without a headcount.
- **All art is procedural pixel art**, drawn in code in an autumn-twilight palette (`sprites.js`): no
  asset files, and every sprite shares one light direction. Hand-drawn sprites could replace them
  later.
- The forest floor is one pixel texture painted from the map: leaf litter with fallen leaves, moss
  along the stream, dry heath on the hill, each clearing's own floor, worn paths, ash under the fires,
  pebbles round the ponds, and the stream bed.
- Anything within arm's reach dissolves (dithered), so a fern at your feet never fills the screen.
  Mist and veils are softly blended instead, because a dithered pattern that large reads as a
  checkerboard.
- Portrait phones get a wider field of view so you can still see around you.

**Controls.** W/S or ↑/↓ walk, A/D or ←/→ turn, Q/E sidestep, Shift run. Drag with the mouse (or
R/F, PageUp/PageDown) to look around and up. Tab or M opens the automap, and Enter talks while
you're in a clearing. On touch, drag on the left side to walk and on the right side to look.

**What changes in the design:**

- **Travel validation (§6).** With free roam, a trip can cut through the trees, so the room graph's
  path distance isn't a floor any more. Use the straight-line distance (blocked only by the stream
  except at crossings) ÷ run speed as the minimum. It's simpler and still stops teleporting.
- **Presence = being inside a glade.** Walking within a clearing's radius joins its room; walking out
  leaves it. `depart`/`arrive` become implicit in position updates the client sends while it's near a
  glade's edge. Nothing about positions inside the woods is stored (§7 stands).
- **The paintings.** The current room paintings no longer have a role in this view. They could become
  loading or "postcard" art, a gallery, or be retired.
- **Room UI.** The orbs-and-chat overlay from today's app is replaced by spirits in the scene and the
  fireside log. Block and report would hang off clicking a spirit.

**Open questions for this direction:**

1. **Art direction.** Keep the procedural sprites (consistent, zero assets, easy to vary) or
   commission hand-drawn ones for the clearings' centrepieces?
2. **Sound.** Fire crackle, stream, wind, footsteps, an owl. Probably the single biggest atmosphere
   gain still missing.
3. **Comfort and accessibility.** Head-bob is subtle; offer a setting to turn it off. Consider
   click-to-walk for people who find first-person movement hard, and a text description of the
   current place for screen readers.
4. **Phones.** Drag-to-walk works; a proper on-screen stick may feel better. Test on real devices.
5. **Performance.** About 3,400 sprites (3,250 of them trees) render in one instanced draw. Fine on desktop; check on
   low-end phones and drop the pixel count if needed. The woods chunk (Three.js, astronomy-engine,
   the star catalogue) is large; it loads only on this route.
6. **Whose sky?** The prototype shows one Midwest place for everyone. Options: keep one shared sky
   (everyone sees the same moon, which suits a shared place), let people pick a place in settings,
   or use the browser's time zone to pick the nearest city. Never ask for precise location.
7. **Daytime.** Live time means noon looks like an autumn day, not twilight. Keep it honest, or
   clamp the woods to dusk-to-dawn and show daytime as a long, low-sun afternoon?
8. **Seasons.** The woods are set in late autumn. They could follow the real season too (snow,
   spring green), or stay in autumn as the woods' own season.

## 13. In the app

The woods are the main view. What the server does now, and what changed from the sketch in §6:

**Joining: you arrive by boat.** A woods client joins with `join {woods: true}`. The server answers
with a `welcome`: your shade id and name, today's **woods seed**, a **resume token**, every
clearing's occupancy, **your boat** (`{id, bearing}`) and **every boat on the shore**. Then it
sends `departed {from_room_id: null}`: you're on the beach, in no clearing. The client grows the
woods from the seed, so everyone walks the same woods today. You start beside your boat facing
inland, under the line *you have come ashore on the island*. (Classic clients still spawn in a
clearing.)

**Boats.** Each woods visitor's boat is pulled up at a bearing (radians round the island) that the
server picks at random, keeping it clear of the boats already there. Every client finds the same
beach along that bearing (`landingAt` in `woods/shore.js`), at the water's edge with its bow up
the beach, nudged along the shore if the stream comes out there. When anyone lands or leaves, woods
clients get `boats {boats: [{id, bearing}]}`. A boat leaves when its visitor disconnects, and is put
back where it was if they resume. Boats are anonymous: a random id and a bearing, nothing that ties
one to a shade. They're drawn Doom-style, side-on or end-on depending on where you're looking from,
with a small lantern at the stern so you can spot them along a dark beach. They're solid to walk
into. Your own boat is marked on your map.

**Walking in from the boat takes time too.** The first arrival from the shore must take at least the
walk from anywhere your boat could lie along its bearing (between the deepest bay and the longest
point, `woods_service.SHORE_INNER/OUTER`) to the clearing. A modified client can't land and
step straight into a clearing across the island. `minTravelFromShore` in `woods/travel.js` mirrors
it, and a test checks it never exceeds the real walk on generated islands.

**The seed** is `<date>-<6 hex>`: the date in US Central standard time (the woods regrow at
midnight), plus an HMAC of the date with the server's secret. You can't grow tomorrow's woods
early. (`backend/app/services/woods_service.py`)

**Walking.** The client tracks where you stand and keeps the server in step (`woods/travel.js`):

| C→S | When | Server |
|---|---|---|
| `depart {}` | You walk more than 1.5 units past a glade's edge | Leaves the room's presence, notes `{from, at}` in memory, answers `departed`. Chat closes. |
| `arrive {room_id}` | You walk into a glade | Accepted straight away if it's where you left from. Otherwise only after the **walking-time floor** and if there's space; then a normal `room_snapshot`. Refused with `too_soon` (+ `retry_after`) or `clearing_full`; the client waits and asks again. |

**The walking-time floor needs no map on the server.** Clearings stay in their grid cells (jittered
up to 14 units), so the shortest possible edge-to-edge walk between two cells has a lower bound;
÷ run speed × 0.85 slack gives about 4.5 s for neighbours and 20.6 s corner to corner. The same
formula is in `woods/travel.js`, and a test checks it against 30 generated woods. This replaces
porting the generator to Python, which §6 assumed was needed.

**The classic view's `move`** stays (adjacent clearings only), but it obeys the same floor, counted
from when you arrived. Otherwise the old view would be a faster way to follow someone than walking.

**Occupancy.** Woods clients get `occupancy {rooms: {id: count}}` whenever counts change, batched
to at most one update every 2 s. That's counts only, no names or ids. It brightens each clearing's
light and shows as unnamed lights round its fire when you're near. Names appear once you arrive.

**Dropped connections.** When a woods client's socket closes, the server keeps where that shade was
(its clearing, or the clearing it left and when, and where its boat lies) under the connection's
resume token for 2 minutes.
A reconnect with `join {woods: true, resume}` puts you back there with the walk's clock still
running. Tokens are random, single-use, and only work for the same account. A new connection is
still a new shade with a new name, as before.

**The road.** Out of the clearings you carry a lantern (`backend/app/ws/road.py`, `woods/road.js`;
protocol in `backend/README.md`):

- **Raised** (how everyone starts, with a note on landing): every other raised lantern on the road sees
  you, named, and you them, within 300 units (the knoll by day; fog hides them sooner). Their light
  is warm and lights the ground round them; names show within 24 units, and clicking one blocks or
  reports, as in a clearing.
- **Lowered** (L, or the Lantern button): nobody sees you up close and you see nobody up close; your
  own light shrinks to an ember. It goes out at once but takes 10 s to raise again, so nobody can
  flicker in and out at someone. It stays lowered through a dropped connection.
- **Everyone** on the road also shows to those who can't see them properly as a faint, unnamed light
  34–140 units away, 2.5 s late, jittered and hidden by a glade's mouth (the §7 rules, now real).
- **Greetings, not talk.** Enter opens six set greetings, picked by number while you keep walking:
  a wave (the lantern swings and brightens, no words), good morning/afternoon/evening, over here,
  follow me, come and sit at the nearest clearing you know, safe wandering. One every 3 s, to raised
  lanterns within 30 units. They show over the lantern and in a line at the foot of the screen.
- **Clearings are unchanged**: walking in, the firelight shows you to everyone there, lantern or not.
- **Blocks** hide two people from each other on the road, both ways. **Reports** from the road are
  allowed for 10 minutes after meeting someone close by.
- **Positions** are reported about 5 times a second while on the road, kept in memory only, and
  checked: a walk has to start where it could have, and nobody moves faster than running.

**Not done yet:**

- **Hidden tabs.** A browser pauses a hidden tab's rendering, so a hidden tab doesn't report walking.
  You (and, to others, your lantern) stay wherever you were until you come back, which is harmless.

## Trying the prototypes

```bash
cd frontend
npm run dev
# 2.5D woods:  http://localhost:5173/prototype/woods        (?seed=anything for other woods)
# 2D map:      http://localhost:5173/prototype/paths
npm test        # generator, navigation, terrain, island, sky, travel, minor places, layout and collision tests
```

No login or backend is needed for these two. In the offline woods, Tools sets the sky time and place,
pixel size, dithering, how far you can see, and the seed. The spirits there are simulated. The real
woods at `/` have the same Tools, except the seed (that's the server's).

All under `frontend/src/`:

| File | What |
|---|---|
| `views/WoodsView.vue` | The main view: the woods, connected to the server; block/report menu |
| `woods/TwilightWoods.vue` | The woods engine: loop, input, chat, labels, automap, tools; draws whatever company it's given |
| `woods/company.js` | Who else is there: real shades (live) or simulated spirits (demo) |
| `woods/travel.js` | The walking-time floor, and keeping the server in step as you walk in and out of glades |
| `woods/terrain.js` | The land: rolling ground, the hill, glade bowls, the stream channel, ponds |
| `woods/clearings.js` | Each clearing's theme: floor, set piece, light, air, particles, gateway markers |
| `woods/sites.js` | The 6–8 minor places: kinds, words, and where they go each day |
| `woods/parchment.js` | The map: parchment, the woods in ink, revealed as you explore |
| `woods/shore.js` | The island: the coast, the beaches, the lake's level, and where you can walk |
| `woods/layout.js` | Where every tree, prop, set piece and light stands, and what blocks you |
| `woods/controller.js` | Free-roam movement, looking up and down, and collision (trunks, water, bridges, edges) |
| `woods/sprites.js` / `ground.js` | Procedural pixel-art sprites, the distant treeline, and the forest floor |
| `woods/shading.js` / `scene.js` | Doom-style banded lighting, water, particles, and the Three.js scene |
| `woods/sky/astro.js` | Sun, Moon, planets and sky rotation for a time and place; light and air from them |
| `woods/sky/render.js` | The sky dome, stars, Milky Way, planets, Moon phase and Sun |
| `woods/sky/stars.json` / `milkyway.json` | Star catalogue and Milky Way outline (sources in `sky/SOURCES.md`) |
| `woods/spirits.js` | Simulated spirits for the demo: gathering at fires, talking, answering |
| `woods/map/generator.js` | The woods: clearings, stream, links, paths, trails, crossings, bridges, room graph |
| `woods/map/network.js` / `walker.js` | Path-constrained walking and routes (the 2D view; also drives the simulated travellers) |
| `woods/map/wisps.js` | Simulated travellers + the distant-light rules |
| `woods/map/decor.js` / `renderer.js` | Tree placement; the lantern-lit 2D view (the automap) |
| `prototype/WoodsDemo.vue` | The woods offline (`/prototype/woods`) |
| `prototype/paths/PathsPrototype.vue` | The 2D page (`/prototype/paths`) |
| `classic/` | The first clearing view (`/classic`), kept for the record |

Server side: `backend/app/services/woods_service.py` (seed, floor, resume) and the `depart` / `arrive`
handlers in `backend/app/ws/handlers.py`; tests in `backend/tests/api/test_woods.py`.
