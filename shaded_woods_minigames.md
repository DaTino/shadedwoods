# Shaded Woods: Games in the Woods (minigame brainstorm)

Status: **all sixteen built** (see [Built](#built)). Playtest them all at `/prototype/arcade`. The
"Also in the margins" ideas are still only ideas.

These are sixteen small **arcade games** for the twilight island. Each is simple to pick up, quick
to play, and easy to play again. Each lives at a place in the woods and takes its look and feel from
it. The tone stays the woods' own: evocative, a little haunted, rooted in nature. Each game has:

- **a haunting**: one quiet, uncanny turn
- **a keepsake**: something you keep in your journal
- **a field note**: one line, true and light; a bit of colour, not a lesson

(The first draft leaned educational. Of its ideas, Join the Stars, Skipping Stones and Leaf Boats
are kept here and given more game. The rest were set aside; they're in git history.)

---

## How the games fit the woods

- **Found at places.** No menu. Each game lives somewhere: a clearing, a minor place, the shore,
  the knoll, a bridge. Close by, a faint prompt says **Space / tap: play**. Walk away and it ends.
- **Arcade-simple.** One button, or a direction and a button, or a pointer. Rounds of thirty seconds
  to three minutes. It gets faster and harder as you go, there's an instant retry, and you can
  always tell why you lost.
- **A cabinet in the woods.** Most games play in a small inset screen, framed in parchment and drawn
  in the woods' own pixel art and palette, so they feel found rather than bolted on. A few play
  out in the 3D woods themselves: the stars, the stones on the lake, the leaf on the stream,
  rowing, the cairn.
- **Today's run.** Where it makes sense, the day's seed sets the layout (the bramble maze, the order
  of the woodpile, where the wisps drift), so everyone plays the same run today and it's different
  tomorrow.
- **The day and the sky decide some of it.** Some games are only at night. Real meteor showers make
  the knoll busy. Calm nights skip stones farther.
- **Scores are yours.** Personal bests (today's and all-time) live in your journal, on your
  device. A place can show **tonight's best here** as a bare number, like notches cut in a post,
  with no names. Nobody can be looked up or ranked.
- **Together, the woods' way.** In clearings, where presence is already shared, some games are
  co-op: everyone there plays the same round. Elsewhere, company is only anonymous traces: ghost
  leaves, cairns left standing, lanterns on the lake, lines in the sky. Nothing ever shows where
  anyone is.
- **Hauntings never punish.** At most one per game: something that answers, something that shouldn't
  be there. Never a jump scare, and never a way to lose.
- **Hauntings are yours alone, and only glimpses.** A haunting is something only you see: the flame
  watching you, a stone skipping back, a spark nobody else saw. It never changes the shared world,
  and never changes a fact you could compare with someone else (the time, the sky, where things
  are). Two people chatting by a fire should never disagree about when the moon rises.

---

## The sixteen

| # | Game | Where | When | Kind of game | Alone or together |
|---|---|---|---|---|---|
| 1 | Join the Stars | Moonrise Knoll | dark nights | trace and catch, against the clock | both (lines left in the sky) |
| 2 | Skipping Stones | the shore | any | three-tap timing throw, trick targets | both (tonight's best on this beach) |
| 3 | Leaf Boats | bridges over the stream | any | steer down the rapids, time trial | both (ghost leaves) |
| 4 | Wisp Line | Twilight Grove | any | gather a growing trail of wisps | together in the grove |
| 5 | Moth to the Lantern | The Left Lantern | night | one-button flutter | alone |
| 6 | The Bramble Run | Bramble Edge | any | maze chase | alone |
| 7 | Runebreak | Stone Circle | any | bounce a spark round a ring of stones | together: each guards an arc |
| 8 | The Golden Fall | Elder Boughhall | any | catch the right leaves, in ten levels | together (today's levels, and the lanterns) |
| 9 | Hold Back the Dark | Deep Shade | night | defend the fire | together: the dark comes from more sides |
| 10 | Night Rowing | your boat, on the lake | any | endless row through the dark | both (lanterns left on the lake) |
| 11 | Cairn | boulder shores, the knoll | any | drop-and-balance stacking | both (your cairn stays standing) |
| 12 | Toadstool Hop | Dimwater Reach | night | hop to the safe kind before the rest sink | together (live, on the server) |
| 13 | Two Lights | The Mirror Pool | still nights | steer a light and its reflection at once | alone |
| 14 | The Woodpile | The Lone Chimney | dusk or night | falling logs, stack and burn | alone |
| 15 | Statues | The Nameless Stones | any | creep, and freeze when it looks | alone |
| 16 | Firefly Jar | Mossy Clearing | night | answer each firefly's code | together (jars warm the pool's light) |

---

### 1. Join the Stars

*On the knoll the whole sky is above you, and tonight it's the real one.*

**Where and when.** Moonrise Knoll, once it's dark enough for stars.

**Play.** A constellation's stars pulse in the real sky. Join them in one unbroken stroke before the
moonlight or cloud washes them out; a ring round the edge drains. Each wrong star costs time. Then
the next figure lights up, a little faster. Between figures, shooting stars streak across: flick at
one to catch it for bonus time. On real meteor-shower nights (the Geminids in mid-December, the
Perseids in mid-August), they come thick and fast and the round turns into a frenzy.

**The haunting.** Now and then there's a figure no book names. Its lines are already half-drawn,
and it's gone the next night.

**Keepsake.** A star chart that fills in figure by figure, and each shooting star you caught as an
ink spark in its margin.

**Together.** The lines everyone drew tonight glow faintly in everyone's sky until the woods
regrow. The more often a line was traced, the brighter it is. Anonymous.

**Field note.** The Geminids come from the dust of an asteroid, not a comet.

**Build notes.** The real star catalogue and positions already exist (`sky/`). This needs star
picking on screen, a figure list, and a small table of meteor-shower dates.

---

### 2. Skipping Stones

*The water carries the lantern light.*

**Where and when.** Any sandy or shingle shore. Calm nights skip
farthest; wind brings chop.

**Play.** Three quick taps make a throw:

1. **Power.** Stop a swinging bar.
2. **Tilt.** Stop a rocking stone near flat.
3. **Spin.** Tap fast.

Then watch it go and count the skips. Floating leaves score bonus points if you skip over them.
Some nights a ring of lantern-light drifts on the water: skip through it for a multiplier. Every
fifth stone is a perfect skimmer, if you can find the flat ones on the beach.

**The haunting.** On still nights, sometimes, a stone comes skipping back out of the dark from the
other side of the lake.

**Keepsake.** Your best skip of the day, and a sketch of the stone that did it.

**Together.** "14: tonight's best on this beach", with no name. Your rings on the water are seen
by anyone nearby.

**Field note.** Stones skip best tilted about 20° to the water.

**Build notes.** The lake, the beaches and the shore model exist (`shore.js`). It needs throw
physics (simple and generous) and ripple rings on the lake.

---

### 3. Leaf Boats

*From the bridge, the stream runs down to the lake.*

**Where and when.** Any footbridge.

**Play.** Pick a leaf (a curled oak leaf is quick but twitchy; a flat maple leaf is steady but slow)
and drop it. Then steer it down the stream from just above, puffing left and right. It rides the
current: the middle is fast, the banks are slow, and eddies spin you round. Dodge rocks, snags and
little falls, and collect floating seeds. Make the next bridge, or the lake, in the best time you
can.

**The haunting.** Racing beside you are pale **ghost leaves**, other visitors' runs from earlier
today. Sometimes one of them reaches the lake before it was dropped.

**Keepsake.** Your fastest leaf of the day, pressed, with the date.

**Together.** Ghost leaves only: anonymous, and at least an hour old, so they never give away who's
around.

**Field note.** A stream runs fastest in its middle, and on the outside of a bend.

**Build notes.** The stream and bridges exist. It needs a flow field along the stream (fast down the
middle, slower at the banks) and a short list of ghost runs per bridge per day on the server.

---

### 4. Wisp Line

*Figures wait at the end of the grove.*

**Where and when.** Twilight Grove, any time.

**Play.** Lost wisps drift in the violet mist. Brush past one and it follows you, in a line that
trails behind. Gather more and the line grows longer and harder to steer. Don't cross your own
line, and don't touch the hooded figures. Bring the line to the fire to bank it: the longer the
line, the bigger the multiplier, and the bigger the risk. The mist thickens as you go.

**The haunting.** When your line is very long, one wisp in it is one you never gathered.

**Keepsake.** Your longest line, drawn in the journal as a ribbon of dots.

**Together.** Everyone in the grove gathers from the same mist. Lines banked at the same moment
make the fire flare, for a bonus to all.

**Field note.** Will-o'-the-wisps over marshes were probably marsh gas catching light.

**Build notes.** The grove, its wisps and the hooded figures exist. It's a snake-style game played
in a cabinet view of the grove, with a shared mist and score per clearing over the existing
connection.

---

### 5. Moth to the Lantern

*Someone set it down here, and it is still burning.*

**Where and when.** The Left Lantern, at night.

**Play.** You're a moth circling the lantern, as moths do. Hold to flutter outward, and let go to be
drawn back in. Gather the motes of light round the circle: the nearer the flame, the more each is
worth, but touch the flame and you're done. Drift too far out and you're lost in the dark. Falling
leaves knock you about (three and you're down), gusts push you out, and it gets quicker. *(As built:
the first draft had the moth flying up and down toward the glow. Circling fits moths better.)*

**The haunting.** At your highest scores, the flame in the lantern turns to watch you.

**Keepsake.** A moth for your best flight, its wing pattern grown from the score.

**Field note.** Moths don't aim for the light. They keep their backs to it, and so they circle.

**Build notes.** The smallest game here: one button, one screen. A good first build for the cabinet
frame everything else would use.

---

### 6. The Bramble Run

*A lantern hangs among the thorns.*

**Where and when.** Bramble Edge, any time.

**Play.** You're a wren in the brambles, eating the last berries along the runs while four hunters
work the thicket, each in its own way: the weasel follows you, the stoat cuts you off, the adder
wanders, and the fox lies in wait. Eat a rose hip and the wren sings, loud as wrens are, and for a
few seconds the hunters turn tail: they go dark but for a pale rim and the whites of their eyes,
and tremble, flashing back to their colours just before they turn again. The wren is outlined and
carries a little warm light, so it stands out on the thicket floor.

**Four thickets a day.** The day's seed grows four mazes, the same for everyone: a blackberry
tangle, blackthorn (whose runs tend to go across), a holly brake (whose runs go up and down) and an
ivy-hung hollow (with more ways round). Each round is the next thicket, and after the fourth they
come round again. Each looks like what it is: leafy hedges and arching canes over earth runs strewn
with fallen leaves, with blackberries, sloes, holly berries or ivy berries to eat.

**The haunting.** When the last berry's gone, the lantern in the brambles goes out, the hunters stop
where they are, and all that shows of them is their eyes, waiting.

**Keepsake.** The thicket you were caught in, inked, with your route through it.

**Field note.** Wrens are small enough to live in the brambles all winter, and loud enough to fill
them.

**Build notes.** A maze chase in the Pac-Man line, made our own: woodland creatures and thickets,
four mazes a day grown from the woods' seed. Fully client-side. The first thicket is the maze the
day has always grown, so older keepsakes still draw the right one.

---

### 7. Runebreak

*The stones keep a small white fire.*

**Where and when.** Stone Circle, any time.

**Play.** The white fire spits a spark, and it bounces around inside the ring of standing stones.
You hold a lantern that slides round the rim of the circle. Keep the spark in and knock it into the
stones. Each strike lights a rune. Light every rune on every stone to clear the round. The spark
gets quicker, and sometimes splits.

**The haunting.** After the last rune, the stones hum. Then the fire spits one more spark, and it
isn't yours.

**Keepsake.** The rune pattern from your best round.

**Together.** Everyone in the circle plays the same round. The rim divides into arcs, one per shade,
and you guard yours.

**Field note.** Some stones really do ring like bells when struck.

**Build notes.** A circular brick-breaker in a cabinet view of the circle, using the megalith and
rune sprites. Co-op needs a shared spark per clearing (authoritative on the server, or one player's
client).

---

### 8. The Golden Fall

*An old tree holds the way open.*

**Where and when.** Elder Boughhall, any time.

**Play.** The wind shakes the elder and gold leaves spiral down. Slide your basket under them and
catch them. Let the crimson ones fall: one in the basket spoils a gold leaf. Dodge the acorns,
which knock up to three out. Gusts carry everything sideways. Unbroken catches build a streak, and
the bigger the streak, the brighter your basket glows.

**Levels.** It falls in ten levels. Each lets down a fixed number of gold leaves (14 in the first,
two more each level after) and you must catch enough of them to go on (8 of 14 at first, 24 of 32
by the tenth). A tally along the top shows the level's gold leaves, caught, still to fall and
lost, with a mark at how many you need. The round ends as soon as too few are left, or when you
clear the tenth and the elder is bare. Each level the fall is thicker, faster and windier, and more
of it crimson (from about one in eight to about half), and from the fourth, acorns fall too.

**The haunting.** One leaf falls up.

**Keepsake.** A pressed gold leaf for every hundred caught.

**Together.** Each level falls the same for everyone today. The night's tally lights the elder's
lanterns one by one, for everyone, until dawn.

**Field note.** The gold was in the leaves all summer. It shows when the green fades.

**Build notes.** A catching game in a cabinet view under the elder. The shared tally lives per
clearing in Redis until dawn.

---

### 9. Hold Back the Dark

*The dark is thickest here.*

**Where and when.** Deep Shade, at night.

**Play.** Your lantern sits by the cold blue fire. Shapes of mist creep in from the dark toward it.
Tap a shape to flare your lantern at it and drive it back. Each flare burns oil. Fireflies drift
through, and catching one refills the oil. Hold out until the little clock reaches dawn. Each night
comes in faster waves.

**The haunting.** When you win, the last shape doesn't go back into the dark. It sits down by the
fire.

**Keepsake.** A tally of the nights you've kept.

**Together.** Everyone in Deep Shade defends the same fire. The more of you, the more sides the dark
comes from, and the better it feels to hold.

**Field note.** Your eyes need twenty minutes in the dark to see their best, and one bright flash
undoes it.

**Build notes.** A defence game in a cabinet view of the clearing at night. Co-op shares the waves
and the fire's health per clearing.

---

### 10. Night Rowing

*You came ashore here. The lake is still out there.*

**Where and when.** From your boat, wherever you landed. Any time; best at night.

**Play.** Push off and row: alternate left and right in rhythm to keep moving, and favour one side to
steer. Pass between rocks and drifting logs, and gather the floating lanterns. The farther out, the
rougher the water, and your boat's lantern is burning down. Turn back in time.

**Fog.** Fog banks sit low on the water: dark, billowing clouds you can see coming, to row round or
into. Inside it's a dim murk and you see only a little way ahead (nine lengths), but that's where
lanterns gather (two or three to a bank, glimmering through it), along with the odd rock you won't
see until it's close. Every lantern you've gathered lets you see five lengths further in fog, and
makes the banks thinner to look into from outside.

**The haunting.** In the fog, an empty rowing boat drifts up beside you, side on, nobody at its
oars, which dip in time with yours. It's gone when you come out of the fog.

**Keepsake.** How far out you rowed, and the lanterns you gathered strung across the page.

**Together.** Set one of your gathered lanterns on the water and it floats near your landing for
anyone to see tonight. Anonymous.

**Field note.** The Great Lakes hold about a fifth of all the fresh surface water on Earth.

**Build notes.** It uses your boat, the lake plane and the shore (`shore.js`, `landingAt`). It's a
3D endless-rower on a separate stretch of lake (or the real one, bounded), and you're set back down
by your boat at the end.

---

### 11. Cairn

*Somebody always stacks stones on a quiet beach.*

**Where and when.** Boulder shores, and the top of Moonrise Knoll.

**Play.** A stone swings on a cord. Tap to drop it. Every stone is a different shape, and the wind
gets up the higher you go. How high can you build?

**Balance you can see.** Each stone rests on the one below across the span where their flat faces
meet. If the weight of everything above a stone sits past the edge of that span, the stones from
there up tip over that edge together, come apart, and tumble down onto the shore, and the round is
over once they've fallen. A stack that holds, but with its weight near an edge, rocks toward that
edge and settles: the nearer the edge, the bigger the rock, so a near miss shows. A stone that
misses the stack, or tips off the top on its own, rolls away: three of those and you're done.

**The haunting.** Next time you pass your cairn, it has one more stone on top than you left it
with.

**Keepsake.** A sketch of your tallest cairn.

**Together.** Your tallest cairn of the day stays standing where you built it, in the 3D woods, for
anyone walking that shore, until the woods regrow. Anonymous.

**Field note.** On real trails, cairns mark the way, so leave them be, and don't build new ones.

**Build notes.** 2D stacking physics in a cabinet view: the balance rule decides, and the tipping
(a rigid group turning about the edge until it's past saving), tumbling, bouncing and rocking show
it. The finished cairn becomes a set of boulder
sprites at that spot, kept per day on the server.

---

### 12. Toadstool Hop

*Pale caps standing in still water.*

**Where and when.** Dimwater Reach, at night (it moved here from the Mushroom Ring, which has A Night
in the Ring now).

**Play.** Toadstools stand in the Reach's still pool: twenty-one on a five-by-five grid (its corners
are open water), each one of four kinds to begin with, and each kind its own colour and pattern so
it reads without colour: red with white spots, brown with a pale ring, violet with stripes, and pale
with a dark eye and a glow. New kinds come up as the rounds go on: gold with dark scales at round 6,
blue with fine pale speckles at 12, green with fat pale warts at 20. Each shimmers a moment the first
time it comes up, and the line names it. With more kinds, fewer caps stay up, and the dash to one is
longer. You're a small frog, and you hop one toadstool at a time (the arrows, or tap
the one next to you). Each round a firefly lands on one kind, shown at the top with a bar running
down; when it runs out, every other kind sinks. Be on the right kind, or go in with the rest:
three splashes and you're out. Each sinking you stay dry through scores a point. The warning gets
shorter every round (three seconds down to one), and the toadstools that sank come back up as other
kinds, so you can't learn where to stand. Forty rounds and the ring rests.

**Together.** Played live: everyone in the Reach hops the same rounds on the same toadstools, run by
the server, as Runebreak is in the Stone Circle. Other frogs take your shade's colour. Arrive while
a game is going and you watch, then hop in at the next one. Each frog's score is its own; tonight's
best here is kept anonymously.

**The haunting.** Now and then, as the toadstools come back up, there's one frog more than there
should be, pale, on a far cap. Then there isn't. Nobody else sees it.

**Keepsake.** A toadstool with a frog on it, and a mark for every sinking you stayed dry through.

**Field note.** Wood frogs freeze nearly solid in winter, and thaw out alive in spring.

**Build notes.** Inspired by Hexagon Heat (Mario Party 2), made our own: frogs, four kinds of
toadstool, and the sunk ones coming back as others. The rules are in
`backend/app/services/toadstools.py`, mirrored for the arcade and the offline demo in
`frontend/src/woods/games/toadstool-sim.js` (whose arcade version adds simple frogs for the
"shades present" setting). It replaced the Ring Dance, a four-direction rhythm game that was
hard to play.

---

### 13. Two Lights

*A small black pool that holds the whole sky.*

**Where and when.** The Mirror Pool, on still nights.

**Play.** You guide a light over the water, and its reflection moves with it, mirrored, below.
Above the water there are branches and stones; below, the reflection has its own dangers: drowned
branches, the hanging roots of lily pads, and pike. Lights drift by one at a time, some above the
water and some below: gather each with whichever of your two is in its world. Missing one only
breaks your streak; touching a danger costs one of three lives.

**Gates and reeds.** At first each danger is in one world. From about fifteen seconds in, more and
more come as gates: a danger above and one below at the same moment, lined up so that only one
height lets the light and its reflection both through (narrower as you go, and worth a bonus if
you pass untouched). Every forty seconds or so, a set piece: a stand of reeds rising from the
bottom of the pool through the surface, with one gap above the water and one below, offset, so only
the thin band where they overlap lets both through.

**The haunting.** After a while, the reflection begins to lag behind you. Then it moves first.

**Keepsake.** Your best run, drawn as a symmetrical ink pattern.

**Field note.** A reflection shows the world as if seen from as far below the water as you are
above it.

**Build notes.** A mirrored-control game in a cabinet view of the pool: one input drives two
movers, each with its own obstacle set.

---

### 14. The Woodpile

*It stands where a cottage was.*

**Where and when.** The Lone Chimney, at dusk or night.

**Play.** Logs of different lengths tumble down. Turn them and drop them to build a woodpile beside
the old chimney. Fill a row and it goes into the hearth, which flares. The logs come faster as the
night goes on.

**Controls.** ← → move a log; ↑ turns it one way and ↓ the other; hold Space to drop it faster
(nothing drops all at once). On a touch screen: tap beside the log to move it, tap the log to turn
it, and hold below the pile to drop it faster. There's no mark showing where it will land.

**The haunting.** Every row you burn lights a little more of a room that isn't there any more:
walls, a window, a table, and someone sitting by the hearth.

**Keepsake.** The cottage, sketched as far as you lit it, a different one each day the chimney is
in the woods.

**Field note.** Firewood needs a summer's drying before it burns well.

**Build notes.** A falling-piece stacking game with our own pieces (logs, forked branches) and our
own rules. The cottage reveal is a sequence of sprites. Client-side.

---

### 15. Statues

*Three leaning stones, their names worn away.*

**Where and when.** The Nameless Stones, any time.

**Play.** Creep up to the stones and leave a flower, while a wisp drifts slowly among them. A small
cone of its light always shows which way it faces, so you can watch it come round. Move while it's
turned away, and freeze when it turns to you; bushes hide you. Move in its light and it has seen
you, and you're back at the start. Seen three times, and the night is over.

There are ten levels, one flower each, going round the three stones. Between levels the clearing
dims, and when it comes back the bushes aren't where they were. At first there are ten bushes, and
the wisp turns slowly and honestly. Each level there are fewer bushes (two by the last), it turns
faster, and it looks for longer. From level 4 it fakes: it stops partway round, then either turns
back or carries on. From level 6 it sometimes glances back just after turning away, and from level 8
it sometimes turns much faster than it should. Each flower scores 100, or 150 if it never saw you on
that level. The levels' bushes are the same for everyone that day.

**The haunting.** When you freeze, you can hear something behind you that doesn't.

**Keepsake.** The flowers you laid on your best night, pressed.

**Field note.** Moss grows on the shady side of a stone, which isn't always the north.

**Build notes.** A red-light, green-light game played in the 3D woods or a cabinet view. Client-side.

---

### 16. Firefly Jar

*A still pool in a hollow of moss.*

**Where and when.** Mossy Clearing, at night.

**Play.** Real fireflies court by call and answer, and here you answer. A firefly drifts out over
the pool, glowing faintly, and flashes its code; its code hangs a moment in the air as dots and
dashes. Answer from the grass with the same code: Space, or press anywhere, a tap for a short flash
and a hold for a long one. Answer well and it comes down into your jar, scoring one for each flash
in its code. Each kind has its own colour and code, the same for everyone that night, so you come
to know them. There's no clock: the night goes on until you slip. Miss one (it waits, then goes
out) or answer wrongly, and the night is over.

It starts with two kinds, one short flash and one long. A new kind comes out every fourth answer,
up to seven, with codes up to four flashes long. As the night goes on the flashes quicken a little
(never under a fifth of a second), each firefly waits less for your answer (from about two and a
half seconds down to one), more fireflies blink idly about the hollow, and from the fifteenth answer
a second firefly sometimes starts calling while you're still answering the first. Answer them in
the order they called.

Some pairs of lights in the dark round the rim aren't fireflies but eyes. From the seventh answer
they sometimes blink a code too. Leave those alone.

**The haunting.** The eyes. Answer them and your jar glows cold blue for the rest of the night; the
night goes on. And now and then, after you answer, a pale light far off among the trees answers you
in your own code, a beat late. It never comes closer.

**Keepsake.** Your brightest jar, on the shelf in your journal.

**Together.** Tonight's codes are the same for everyone, and every jar filled tonight makes the
clearing's light a little warmer.

**Field note.** Every kind of firefly flashes its own code, and the one waiting in the grass answers it.

**Build notes.** A call-and-answer rhythm game in a cabinet view over the pool, played with one
button. Client-side.

---

## Also in the margins

- **Be the Scarecrow** (the Scarecrow): step inside it and turn to face the crows before they land.
  The haunting: when you leave, it keeps facing where you last looked.
- **Stepping Stones** (the stream's stepping stones): hop across before the current shifts the
  stones. A crossing game on the real crossings.
- **The Bell Oak**: ring the bell on the beat, rising up the rope. The haunting: the bell rings once
  more after you stop.
- **Owl's Glide** (the Owl's Pine): glide between the trees without a sound, low over the bracken.
- **The Wishing Well** (the Old Well): toss acorns in an arc into the bucket far below. Something
  tosses one back.

---

## What they'd need, shared

- **The cabinet.** A small low-res inset screen drawn with the woods' sprite atlas and palette,
  framed like the parchment map, with integer scaling and the same dithered look. It's built once
  and every cabinet game uses it.
- **Input.** One button, four directions and a pointer, mapped the same way for keyboard, mouse,
  touch and gamepad.
- **Sound.** Arcade games want it more than anything else here. The style is an open question:
  natural, diegetic sounds (fire, water, wings, the bell) or soft, chime-like tunes.
- **The journal.** A second parchment book (key J) with each game's keepsakes, personal bests and
  field notes, kept on your device.
- **Daily seeds.** Games derive their layouts from the woods' seed, so today's run is the same for
  everyone.
- **Server, only for the shared parts.** Anonymous state per clearing or per night, expiring when
  the woods regrow: co-op rounds, tallies, "tonight's best here", ghost leaves, cairns, lanterns on
  the lake, lines in the sky. No positions and no names.

## Built

All sixteen are in the woods (`frontend/src/woods/games/`). Each is found at its place, with a prompt
(**Space**) when you're there and it's open. Some open only after dark. Playtest them all at
`/prototype/arcade`, which keeps a practice journal apart from your real one.

### The shared pieces

- **The cabinet** (`Cabinet.vue`): a small pixel screen in a parchment frame. Its input is one
  button with ← → (Space, ↑ or W, or a tap), or four directions (`controls: 'dirs'`: arrows or WASD
  move, Space is the button). The mouse and touch work throughout.
- **The kit** (`kit.js`): seeded randomness, the banded and dithered pixel look, and
  `sharedClock`. That cuts time into slots with the same seeded randomness for everyone, so people
  playing at a place at the same moment see the same wisps, leaves, waves or swarm. That needs no
  server.
- **The registry** (`registry.js`): every game, where and when it's found, whether it plays in the
  cabinet or in the woods, and the score cap the server believes (mirrored in
  `games_service.CLIENT_SCORED`). **Places** (`places.js`) says which game you're standing at.
- **The journal** (key **J**): bests today and ever, a keepsake for each game, and its field note. It's
  kept on this device. Some keepsakes keep a running count on the device too: nights kept, leaves
  pressed.
- **Tonight's best here**: one anonymous number per game per place.
- **Tallies and traces** (`traces_service.py`, `GET/POST /api/v1/games/tally` and `/traces`):
  anonymous, gone when the woods regrow, believable (validated), and rate-limited.
  - **Tallies**: gold leaves caught under the elder, and fireflies jarred at the pool.
  - **Lines in the sky**: kept only as how often each line was traced.
  - **Ghost leaves**: shown only once they're an hour old.
  - **Cairns**: one per shade per place (your tallest), the owner kept only as a one-way key.
  - **Lanterns on the lake.**

  `traceview.js` draws the cairns and lanterns in the woods. The sky draws the lines
  (`sky/render.js` `setLines`). The pool's light warms with tonight's fireflies.
- **Sound**: the ten CC0 recordings, plus simple chimes and an ember's hiss made in code. Every sound
  can be heard at `/prototype/sounds`.

### The sixteen

| # | Game | Where | When | Plays | Together, as built |
|---|---|---|---|---|---|
| 1 | Join the Stars | Moonrise Knoll | dark enough for stars | in the woods: you look up at the real sky | Lines traced tonight glow faintly in everyone's sky. Meteor showers (±6 days of each peak) bring many more shooting stars. |
| 2 | Skipping Stones | sandy or shingle beaches | any | in the woods | Tonight's best on each stretch of beach. |
| 3 | Leaf Boats | footbridges | any | in the woods: you follow the leaf down the real stream | Ghost leaves from that bridge, at least an hour old. Today's rocks, eddies, falls and seeds are the same for everyone. |
| 4 | Wisp Line | Twilight Grove | any | cabinet | The same mist (wisps) for everyone in the grove. |
| 5 | Moth to the Lantern | The Left Lantern | night | cabinet | Tonight's best. |
| 6 | The Bramble Run | Bramble Edge | any | cabinet | Today's four thickets are the same for everyone. |
| 7 | Runebreak | Stone Circle | any | cabinet | Played together, live (server-run). |
| 8 | The Golden Fall | Elder Boughhall | any | cabinet | Today's ten levels fall the same for everyone. Tonight's tally lights the elder's twelve lanterns, shown in the game. |
| 9 | Hold Back the Dark | Deep Shade | night | cabinet | The same waves for everyone there. The more shades present, the more sides the dark comes from. |
| 10 | Night Rowing | your own boat | any | cabinet: a pseudo-3D view from the boat | Bring back a lantern and one floats near your landing tonight, in the woods. |
| 11 | Cairn | boulder shores (one spot per stretch), and beside the knoll's cairn | any | cabinet | Your tallest cairn of the day stands at that spot in the woods. |
| 12 | Toadstool Hop | Dimwater Reach | night | cabinet | Played live: everyone in the Reach hops the same rounds on the same toadstools. |
| 13 | Two Lights | The Mirror Pool | night | cabinet | Tonight's best. |
| 14 | The Woodpile | The Lone Chimney | dusk or night | cabinet | Today's logs come in the same order for everyone. |
| 15 | Statues | The Nameless Stones | any | cabinet | Tonight's best. |
| 16 | Firefly Jar | Mossy Clearing | night | cabinet | Tonight's codes are the same for everyone. Tonight's jars warm the pool's light in the woods. |

### Where the builds differ from the designs above

- **Night Rowing** plays in the inset screen, as a pseudo-3D view from your boat, rather than out on
  the 3D lake. The lanterns you bring back do appear on the 3D lake.
- **Cairn** plays in the inset screen. The cairn you build then stands in the 3D woods. Its haunting
  is a glimpse rather than a change: from a little way off you see one more stone on top of your
  cairn, and it's gone when you get close. Others see your cairn as you built it.
- **Statues** plays in the inset screen.
- **Two Lights**: the reflection that lags, then leads, is a second, harmless reflection. Your real
  one always moves with you, so the haunting never punishes.
- **Hold Back the Dark**: each night you've kept makes the next come faster (counted on your device).
  The fire's health isn't shared between shades.
- **Wisp Line**: lines banked at the same moment don't make the fire flare for everyone; that needs
  live sharing, as Runebreak has.
- **The Golden Fall**: the elder's lanterns are lit in the game's own view, not in the 3D clearing.
- **Toadstool Hop**: a little plip for every hop, a plop for a splash, and a soft note as the firefly lands.

## Next

- **Live co-op for the clearing games.** Wisp Line and Hold Back the Dark share rounds by the
  clock. Real shared state, as Runebreak has, would let banked lines flare
  the fire for everyone, and let shades defend one fire together.
- **Tuning after playtests**: speeds, timers, score curves, and which sounds suit which moments.
- **The margins**: Be the Scarecrow, Stepping Stones, the Bell Oak, Owl's Glide, the Wishing Well.

## Decided

1. **Sound:** natural sounds, using free recordings; code only for very simple effects.
2. **Tonight's best here:** shown, anonymously, per place.
3. **Joining a co-op game:** newcomers watch the current round and join the next.
4. **Hauntings:** only you see them, and they never change a fact you could compare with someone
   else.
5. **Where games play:** mostly in the inset screen, with a few in the 3D woods for variety.
