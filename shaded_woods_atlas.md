# Shaded Woods: Atlas of Places and Games

The reference list of what's in the woods: the major landmarks, the minor landmarks, and the games,
and which games are found where. Update it when you add or change any of them. The code is the
source of truth; each section names the files to check.

Status: **Built** (in the woods today), **Planned** (decided, not built), **Idea** (worth keeping).

---

## Major landmarks

### The island

These are in every day's woods, in the same form.

| Landmark | What it is | Games here | Source |
|---|---|---|---|
| The lake and its shore | The woods are an island in a Great Lake, ringed by beaches of sand, shingle and boulders, of varying widths | Skipping Stones (sand and shingle), Cairn (one spot per stretch of boulder shore) | `shore.js` |
| Your boat | Where you came ashore, at a random point on the shore. Others' boats lie on the beaches while they're here | Night Rowing | `shore.js` (`landingAt`), `company.js` |
| Moonrise Knoll | The hill's summit: a cairn, one bare tree, a few stones, and the whole sky above | Join the Stars, Cairn (beside the knoll's cairn) | `terrain.js` (`chooseHill`), `layout.js` (`SUMMIT_NAME`) |
| The stream | Crosses the island from lake to lake, with footbridges on paths and stepping stones on trails | Leaf Boats (footbridges) | `map/generator.js`, `shore.js` (`runStreamToLake`) |
| The sky | The real sky over the Midwest at your time: stars, Moon phase, planets, meteor showers | Join the Stars | `sky/` |

### The clearings

These are the gathering places, where shades see each other and talk. There's a **pool of 22**, and
each day's woods grow **nine** of them, one in each cell of a 3×3 grid. A cell is 150 units across
(`cell` in `map/generator.js`, mirrored by `CELL` in `woods_service.py`): about 115 units of woods
between neighbouring clearings' rims, twenty seconds' walk. The day's seed picks which
nine and where (`clearingsFor` in `map/rooms.js`, mirrored by `pick_clearings` in
`world_service.py`), so everyone has the same woods today and different woods tomorrow. Over a
month every clearing comes up, each on about four days in ten. A clearing's games come with it, so
they're only open on its days.

The demo can show any of them: `/prototype/woods?visit=clearing_14` puts that clearing into the
day's nine (in the middle cell, if it isn't already there) and starts you there at midnight.

| # | id | Name | Its line | Gathers round | Ground | Gateway | Games here | Status |
|---|---|---|---|---|---|---|---|---|
| 1 | `clearing_1` | Mossy Clearing | a still pool in a hollow of moss | a pool, fireflies | moss | boulders | Firefly Jar (night) | Built |
| 2 | `clearing_2` | Fern Hollow | ferns crowd the hollow between the roots | glowing ferns | fern | roots | none | Built |
| 3 | `clearing_3` | Twilight Grove | figures wait at the end of the grove | wisps, violet air | violet | hooded figures | Wisp Line | Built |
| 4 | `clearing_4` | Stone Circle | the stones keep a small white fire | a white fire | earth | standing stones | Runebreak | Built |
| 5 | `clearing_5` | Deep Shade | the dark is thickest here | a cold blue fire | dark | dead trees | Hold Back the Dark (night) | Built |
| 6 | `clearing_6` | Bramble Edge | a lantern hangs among the thorns | a hanging lantern | thorn | brambles | The Bramble Run | Built |
| 7 | `clearing_7` | Elder Boughhall | an old tree holds the way open | a lantern under the elder, gold leaves | gold leaf | lanterns | The Golden Fall | Built |
| 8 | `clearing_8` | Veilwood | the trees stand in rows into the mist | a lamp post at the end of an avenue | pale | posts | none | Built |
| 9 | `clearing_9` | Dimwater Reach | the water carries the lantern light | a lamp post by a pool, on the shore | shore | reeds | Toadstool Hop (night, in its pool) | Built |
| 10 | `clearing_10` | Tamarack Fen | the needles turn gold, then let go | a lamp at the end of a boardwalk | fen: sphagnum, black water | tamaracks | none | Built |
| 11 | `clearing_11` | The Drowned Wood | the trees stand in the water that drowned them | a fire on the beaver dam (a heron that never moves) | mud and sticks | gnawed stumps | none | Built |
| 12 | `clearing_12` | The Carried Stone | the ice carried it here, and never came back for it | a fire in the lee of a glacial boulder | bracken | boulders | none | Built |
| 13 | `clearing_13` | Ghost Forest | the dunes buried these trees, and gave them back | a driftwood fire among bleached snags | dune sand | bleached snags | none | Built |
| 14 | `clearing_14` | Cedar Tangle | the cedars grow crooked, and the smoke can't find its way out | a stone hearth, its smoke hanging | dark moss | cedars | none | Built |
| 15 | `clearing_15` | Hemlock Falls | water falls where the hemlocks keep it dark | a fire on a ledge beside a waterfall and its pool | wet rock | mossy boulders | none | Built |
| 16 | `clearing_16` | Northlight Heath | the north shows its lights here, some nights | a stone hearth under the open north sky (the aurora, on some nights) | scarlet blueberry | jack pines | none | Built |
| 17 | `clearing_17` | Seedsilk Meadow | the milkweed is letting go of its seeds | a lantern on a post, milkweed silk drifting | dry gold grass, flowers | goldenrod | none | Built |
| 18 | `clearing_18` | Whispering Beeches | the beeches keep their dead leaves, and whisper | a lantern in a great beech's shadow | beechnut husks, pale leaves | beeches | none | Built |
| 19 | `clearing_19` | Coldbreath Sink | the ground fell in here, and a cold wind comes up | a fire at the bottom of a sinkhole, a cave mouth breathing mist | limestone, ferns | limestone ledges | none | Built |
| 20 | `clearing_20` | The Old Burn | it burned here once, and something is still smouldering | a charred stump still glowing inside | ash, fireweed | burnt snags | none | Built |
| 21 | `clearing_21` | Foxfire Clearing | the fallen logs glow green in the dark | a heap of logs glowing with foxfire | moss and rotting wood | crossed logs | none | Built |
| 22 | `clearing_22` | Howling Ridge | something answers from the next ridge over | a fire in a ring of stones on a raised ridge | bare rock, juniper | cairns | none | Built |

### Planned major landmarks

Seven more ideas wait in `shaded_woods_clearing_ideas.md` (the Sugar Bush, Windfall Orchard,
Keelwood, the Pine Nave, Rime Dell, the Last Field, the Old Watch). Picks go in the table below as
they're decided.

| Name | Kind (clearing, or a landmark that isn't a gathering place) | Its line | Where | Game ideas | Status |
|---|---|---|---|---|---|
| | | | | | |

### Adding a major landmark

**A landmark that isn't a gathering place** (as the knoll is) has no presence or chat. It needs:

- its shape and set dressing (`terrain.js`, `layout.js`)
- its ink on the parchment map (`parchment.js`)
- its name, shown when you find it (`checkPlaces` in `TwilightWoods.vue`)
- its games, if any (`games/places.js`)

**A new clearing** joins the pool:

- `frontend/src/woods/map/rooms.js` `CLEARING_POOL` and `backend/app/services/world_service.py`
  `POOL`: its id and name, in both, in the same place. Adding one changes every day's pick, so
  update the shared test vectors (`map/rooms.test.js`, `tests/test_clearing_pool.py`) from the
  client's `clearingsFor`.
- `frontend/src/woods/clearings.js` `CLEARING_THEMES`: its line, ground, what it gathers round,
  light, air, particles (a set can sit `near` the side away from the paths), gateway, mist, and a
  hollow (sunk) or a negative hollow (raised). A hollow never sinks a glade down to the lake.
- `frontend/src/woods/layout.js`: its staging (one `case` per clearing), and `gateway()` for a new
  kind of gateway.
- `palette.js` (its ground's colours under `glade`), `ground.js` (`FLECKS`, for a floor with
  something of its own), `sprites.js` (new sprites, added to the atlas), and `scene.js` (a new kind
  of particle).
- A fire or glow that flickers: its two frames as `<focal>_0` and `_1`, and its width in
  `FLICKERING` in `TwilightWoods.vue`; and `GATHER_WORDS` there, for the chat line's "by the …".
- `frontend/public/rooms/clearing_N.webp`: its painting, for the classic view (`/classic`). The
  clearings from `clearing_10` on don't have one yet; the classic view shows its plain background.
- `games/places.js` `CLEARING_GAMES`, if it hosts a game.
- `controller.test.js` stages every clearing in the pool, and fails if one is crowded or has props
  on its paths.

---

## Minor landmarks

Each day's woods have between **6 and 8** of these **18** kinds, each kind at most once (so each
kind is in the woods on about four days in ten). Six kinds
(marked ✓) can also stand where a trail ends; the rest are only found out in the woods, well off the
paths. Days without a kind have no games there.

| Kind | Name | Its line | Glows / moving | Trail end | Games here | Status |
|---|---|---|---|---|---|---|
| `stone` | The Standing Stone | furred with moss, and older than the paths | | ✓ | none | Built |
| `mushrooms` | The Mushroom Ring | pale caps in a perfect circle | | ✓ | A Night in the Ring (night) | Built |
| `hollow` | The Hollow Oak | wide enough to sit inside, out of the wind | | ✓ | none | Built |
| `shrine` | The Little Shrine | someone still keeps one candle lit | candlelight | ✓ | none | Built |
| `log` | The Fallen Oak | soft with moss, and full of small lives | | ✓ | none | Built |
| `well` | The Old Well | still holding water, and the moon in it | | ✓ | none | Built |
| `arch` | The Gate to Nowhere | a stone arch, standing alone | | | none (a gate to the Far Bluff, from its back) | Built |
| `chimney` | The Lone Chimney | it stands where a cottage was | | | The Woodpile (dusk or night) | Built |
| `graves` | The Nameless Stones | three leaning stones, their names worn away | wisps | | Statues | Built |
| `signpost` | The Blank Signpost | its arms have weathered blank; the paths here move | | | none | Built |
| `bench` | A Quiet Bench | weathered grey, facing nothing in particular | | | none | Built |
| `bell` | The Bell Oak | a bell hangs from a bough; no one rings it | | | none | Built |
| `ribbons` | The Wishing Tree | tied all over with faded ribbons | | | none | Built |
| `owl` | The Owl's Pine | something up there watches, and does not blink | | | none | Built |
| `scarecrow` | The Scarecrow | still keeping a field the woods took back | | | none | Built |
| `mirror` | The Mirror Pool | a small black pool that holds the whole sky | fireflies | | Two Lights (night) | Built |
| `lantern` | The Left Lantern | someone set it down here, and it is still burning | lantern light, moths | | Moth to the Lantern (night) | Built |
| `birches` | The Birch Ring | seven birches in a circle, white as bone | | | none | Built |

Smaller still, and not counted among the eighteen:

- **Trails that end at the water**: "The trail ends at the water".
- **Cairn spots**: one on each stretch of boulder shore, and one beside the knoll's cairn. They're
  where cairns are built and left standing.

### Adding a minor landmark

- `frontend/src/woods/sites.js` `SITE_KINDS`: its name, line, clear radius, floor, and any light,
  particles, or `flat` (it needs level ground).
- `frontend/src/woods/layout.js` `stageSite`: what stands there.
- `frontend/src/woods/parchment.js`: how it's inked on the map.
- `sprites.js`, for new sprites.
- To stand at trail ends as well: `LANDMARK_KINDS` in `map/generator.js`, and `LANDMARK_LABELS` in
  `map/rooms.js`.
- `games/places.js` `SITE_GAMES`, if it hosts a game.

---

## Games

All forty-five are found at their places with a **Space** prompt (or a tap); a clearing's own game is
offered once you've sat down there. Each has a haunting, a keepsake and a field note (designs:
`shaded_woods_minigames.md` for 1–16, `shaded_woods_more_games.md` for 17 on). Each opens on a title screen with its controls, over the game itself, and starts when
you click or press Space (playing again after a round skips it). Playtest them at `/prototype/arcade`.

| # | Game | id | Where | When | Plays in | Together | Status |
|---|---|---|---|---|---|---|---|
| 1 | Join the Stars | `stars` | Moonrise Knoll | dark enough for stars | the 3D woods (the real sky) | Lines traced tonight glow in everyone's sky | Built |
| 2 | Skipping Stones | `skipping` | sandy or shingle beaches | any time | the 3D woods (the lake) | Tonight's best on each stretch of beach | Built |
| 3 | Leaf Boats | `leafboats` | any footbridge | any time | the 3D woods (the stream) | Ghost leaves, at least an hour old | Built |
| 4 | Wisp Line | `wisps` | Twilight Grove | any time | inset screen | The same mist for everyone there | Built |
| 5 | Moth to the Lantern | `moth` | The Left Lantern | night | inset screen | Tonight's best | Built |
| 6 | The Bramble Run | `bramble` | Bramble Edge | any time | inset screen | Today's four thickets for everyone | Built |
| 7 | Runebreak | `runebreak` | Stone Circle | any time | inset screen | Live co-op: the rim shared out in arcs | Built |
| 8 | The Golden Fall | `goldenfall` | Elder Boughhall | any time | inset screen | Today's levels for everyone; tonight's catch lights the elder's lanterns | Built |
| 9 | Hold Back the Dark | `darkness` | Deep Shade | night | inset screen | The same waves; more shades, more sides | Built |
| 10 | Night Rowing | `rowing` | your own boat | any time | inset screen | A lantern you bring back floats near your landing | Built |
| 11 | Cairn | `cairn` | boulder shores; beside the knoll's cairn | any time | inset screen | Your tallest cairn of the day stands there | Built |
| 12 | Toadstool Hop | `toadstool` | Dimwater Reach | night | inset screen | Played live, together | Built |
| 13 | Two Lights | `twolights` | The Mirror Pool | night | inset screen | Tonight's best | Built |
| 14 | The Woodpile | `woodpile` | The Lone Chimney | dusk or night | inset screen | Today's logs, in the same order | Built |
| 15 | Statues | `statues` | The Nameless Stones | any time | inset screen | Tonight's best | Built |
| 16 | Firefly Jar | `fireflyjar` | Mossy Clearing | night | inset screen | Tonight's codes for everyone; tonight's jars warm the pool's light | Built |
| 17 | The Ember Vine | `embervine` | The Old Burn | any time; best at night | inset screen | Everyone who starts in the same round jumps the same vine | Built |
| 18 | Still Water | `fishing` | The Drowned Wood | any time; best at dusk and night | inset screen | Tonight's biggest fish here | Built |
| 19 | Fiddleheads | `fiddleheads` | Fern Hollow | any time | inset screen | Tonight's best | Built |
| 20 | The Lamplighter | `lamplighter` | Veilwood | at dusk or night | inset screen | Tonight's best | Built |
| 21 | The Last Planks | `lastplanks` | Tamarack Fen | any time | inset screen | Each crossing is the same fen for everyone today | Built |
| 22 | Top of the Stone | `topofstone` | The Carried Stone | any time; slicker after dark | inset screen | Today's stones are the same for everyone | Built |
| 23 | What the Wind Uncovers | `windsand` | Ghost Forest | any time | inset screen | Tonight's best | Built |
| 24 | The Way Out | `wayout` | Cedar Tangle | any time | inset screen | Tonight's best | Built |
| 25 | Upstream | `upstream` | Hemlock Falls | any time | inset screen | Today's falls are the same for everyone | Built |
| 26 | By Northlight | `northlight` | Northlight Heath | at night | inset screen | The lights come more easily on nights the aurora is out over the woods | Built |
| 27 | Let Go | `letgo` | Seedsilk Meadow | any time | inset screen | Milkweed shoots where tonight's seeds came down | Built |
| 28 | Whispers | `whispers` | Whispering Beeches | any time | inset screen | Tonight's best | Built |
| 29 | Echo | `echo` | Coldbreath Sink | at dusk or night | inset screen | Tonight's best | Built |
| 30 | Threads in the Log | `foxfire` | Foxfire Clearing | at night | inset screen | Played live: everyone in the clearing grows through the same log | Built |
| 31 | Call and Answer | `howl` | Howling Ridge | at night | inset screen | Shades who start in the same minute hear the same howls | Built |
| 32 | The Rubbing | `rubbing` | The Standing Stone | any time | inset screen | Tonight's best | Built |
| 33 | The Cache | `cache` | The Hollow Oak | any time | inset screen | Acorns other shades dropped today are still on the branches | Built |
| 34 | Keep the Candle | `candle` | The Little Shrine | at night | inset screen | Tonight's best | Built |
| 35 | Under the Log | `underlog` | The Fallen Oak | any time | inset screen | Tonight's best | Built |
| 36 | The Wishing Well | `wishingwell` | The Old Well | any time | inset screen | Tonight's wishes brought back up, as a tally on the rim | Built |
| 37 | Through the Gate | `gate` | The Gate to Nowhere | any time | in the woods | Alone over there | Built |
| 38 | The Moving Paths | `paths` | The Blank Signpost | any time | inset screen | Tonight's best | Built |
| 39 | Stillness | `stillness` | A Quiet Bench | at dusk or night | the 3D woods | Tonight's tale, the same for everyone | Built |
| 40 | The Carillon | `bellrope` | The Bell Oak | any time | inset screen | Tonight's tune, the same for everyone | Built |
| 41 | Ribbon Toss | `ribbons` | The Wishing Tree | any time | inset screen | Ribbons tied tonight stay on the tree | Built |
| 42 | Owl's Glide | `owlglide` | The Owl's Pine | at night | inset screen | Tonight's six stretches, the same for everyone | Built |
| 43 | Be the Scarecrow | `scarecrow` | The Scarecrow | at dusk or night | the 3D woods | Tonight’s seven waves, the same for everyone | Built |
| 44 | Seven Birches | `birches` | The Birch Ring | any time | inset screen | Tonight's best | Built |
| 45 | Stepping Stones | `steppingstones` | The stream's stepping stones | any time | the 3D woods | Tonight's best | Built |
| 46 | A Night in the Ring | `ringnight` | The Mushroom Ring | at night | inset screen | Tonight's five nights, the same for everyone | Built |

The clearings and minor places come and go with the day, and so do their games: a game at The
Old Burn, say, is only there on days the Old Burn is one of the nine. Stepping Stones needs a
stepping-stone crossing on the stream, which about one day in three has.

### The journal

The journal starts empty. A game gets its page the first time you find it and open it (at its
place in the woods, or in the arcade's practice journal), so which games there are stays a
surprise until you come upon them. A page shows your best ever and today's best once you've played
a round to the end, the game's keepsake, and its field note.

### Adding a game

- `frontend/src/woods/games/registry.js`: its number, where, when, whether it plays in the inset
  screen or the woods, its score cap, and its line on playing together.
- `backend/app/services/games_service.py` `CLIENT_SCORED`: the same cap, so the server believes its
  scores.
- `frontend/src/woods/games/places.js`: where it's found and when it's open.
- For tallies or traces: `backend/app/services/traces_service.py`, which says what each game may leave.
- Its design: `shaded_woods_more_games.md` (or a new design doc). Its row here.
- If its score isn't a plain number (a length, a time), `showScore(n)` on the game says how to show it.

The smoke test (`games.test.js`) plays every inset-screen game in the registry automatically.

---

## Where the games are

Every place in the woods has a game: all twenty-two clearings, every kind of minor place, the knoll, the beaches, the boulder shores,
your boat, the footbridges and the stepping stones.
