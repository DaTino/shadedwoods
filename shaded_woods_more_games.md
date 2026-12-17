# Shaded Woods: Games for the Rest of the Woods (ideas)

Status: **all built** (17 to 46). The designs below are what each was built from; "As built" under 17 and 18, and the section "As built: 19 to 46" at the end, say where the games differ from them. Each place in the woods that has no game yet gets one here: fifteen clearings,
thirteen minor landmarks, and the stream's stepping stones. Numbering carries on from the first
sixteen (`shaded_woods_minigames.md`), and the rules are the same:

- **Arcade-simple.** One button, a direction and a button, or a pointer. Quick to play, quick to try
  again, and you can always tell why you lost.
- **Each has a haunting** (yours alone, a glimpse, never a punishment, and never a change to anything
  you could compare with someone else), **a keepsake** for the journal, and **a field note**.
- **Mostly the inset screen**, with a few played out in the 3D woods for variety (marked *woods*).
- **Together** where it fits: rounds shared by the clock in the clearings, tonight's best at a place,
  and anonymous tallies and traces.

The two asked for come first: **17. The Ember Vine** (a jump rope over fire) and **18. Still Water**
(fishing).

## At a glance

| # | Game | Where | When | Plays | Kind of game |
|---|---|---|---|---|---|
| 17 | The Ember Vine ✓ built | The Old Burn | any; best at night | cabinet | jump a burning vine as it swings round |
| 18 | Still Water ✓ built | The Drowned Wood | any; best at dusk and night | cabinet | fishing: cast, strike, play the fish past the snags |
| 19 | Fiddleheads | Fern Hollow | any | cabinet | catch each frond the moment it unfurls |
| 20 | The Lamplighter | Veilwood | dusk or night | cabinet | keep a row of lamps lit as the mist puts them out |
| 21 | The Last Planks | Tamarack Fen | any | cabinet | cross the bog on sinking hummocks |
| 22 | Top of the Stone | The Carried Stone | any | cabinet | climb the erratic, hold to hold, on tired arms |
| 23 | What the Wind Uncovers | Ghost Forest | any | cabinet | dig up what the wind shows before it buries it again |
| 24 | The Way Out | Cedar Tangle | any | cabinet | steer the smoke up through the crooked cedars |
| 25 | Upstream | Hemlock Falls | any | cabinet | a trout leaping up the falls, ledge by ledge |
| 26 | By Northlight | Northlight Heath | night | cabinet | pick blueberries where the aurora's light falls, and keep clear of the bear |
| 27 | Let Go | Seedsilk Meadow | any | cabinet | one milkweed seed, riding the wind |
| 28 | Whispers | Whispering Beeches | any | cabinet | repeat what the beeches whisper |
| 29 | Echo | Coldbreath Sink | dusk or night | cabinet | a bat in the cave, seeing only by its calls |
| 30 | Threads in the Log | Foxfire Clearing | night | cabinet | grow through the log as a glowing thread; last one growing wins (played live, together) |
| 31 | Call and Answer | Howling Ridge | night | cabinet | howl the shape of the answer |
| 32 | The Rubbing | The Standing Stone | any | cabinet | turn the stone's grooves so the rain runs through every rune |
| 33 | The Cache | The Hollow Oak | any | cabinet | a squirrel out on the branches for acorns, and home to the hollow |
| 34 | Keep the Candle | The Little Shrine | night | cabinet | shield the flame from gusts and moths |
| 35 | Under the Log | The Fallen Oak | any | cabinet | a rush of tiny games at the old oak |
| 36 | The Wishing Well | The Old Well | any | cabinet | down the well, deeper than any well should go, by wishlight |
| 37 | Through the Gate | The Gate to Nowhere | any | *woods* | walk through onto the Far Bluff, half a year and half a day away |
| 38 | The Moving Paths | The Blank Signpost | any | cabinet | lay a path to lead a walker out of the clearing, the long way round |
| 39 | Stillness | A Quiet Bench | dusk or night | *woods* | sit still, and the fireflies tell a tale |
| 40 | The Carillon | The Bell Oak | any | cabinet | play the oak's bells; find tonight's tune in the stars |
| 41 | Ribbon Toss | The Wishing Tree | any | cabinet | look up into the tree; flick a weighted ribbon onto a high bough |
| 42 | Owl's Glide | The Owl's Pine | night | cabinet | hunt from snag to snag till first light |
| 43 | Be the Scarecrow | The Scarecrow | dusk | *woods* | through its eyes: shake off the pale things coming out of the trees |
| 44 | Seven Birches | The Birch Ring | any | cabinet | watch which birch the pale thing hides behind |
| 45 | Stepping Stones | the stream's stepping stones | any | *woods* | hop across and back, keeping your balance, as the stream rises |
| 46 | A Night in the Ring | The Mushroom Ring | night | cabinet | step out of the fairy ring a year and a day on |

---

## The clearings

### 17. The Ember Vine

*it burned here once, and something is still smouldering*

**Where and when.** The Old Burn, any time; best at night, when the embers show.

**Play.** Two charred snags lean toward each other across the clearing, and a long vine still
burning along its length hangs between their branches. The wind swings it round and round, and you
stand in its path. Tap to jump as it sweeps under you; hold for a higher jump, when it comes round
fast and high. It speeds up, slows to catch you out, stutters, and sometimes swings back the other
way. Later a second vine joins the first, turning against it, and you have to jump both. Embers fall
off the vine, and landing on one costs you your footing.

**The haunting.** When you finally miss, the vine turns a few more times before it stops, as if
someone were still jumping it.

**Keepsake.** Your longest run, as notches burnt into a stick.

**Together.** Everyone in the Old Burn jumps the same vine. Its swings come from the clock, so you
all clear it or miss it at the same moments, and the last one still jumping takes the round. Like
Runebreak, newcomers watch the round and join the next. Tonight's best run is kept here.

**Field note.** Jack pine cones stay sealed until a fire's heat opens them.

**As built** (`frontend/src/woods/games/embervine.js`). You face the vine, a snag either side. Space
(or a tap) jumps; holding it on the way up jumps higher. The vine speeds up from 2.4 to about 6
radians a second, with stutters, surges and reversals (it slows to a stop and comes round the other
way); the second vine joins at 45 seconds; embers start falling at 15 seconds, and landing on one
stops you jumping for a moment. Rounds start every 8 seconds, and each round's tricks and embers
come from the day and the round, so everyone who starts in the same round jumps the same vine.
After a miss the vine keeps turning, with a puff of ash where you stood each time it passes, then
slows and stops. Score: jumps (cap 2,000). Not built yet: "the last one still jumping takes the
round", which needs the game to know who else is in it (as Runebreak does).

### 18. Still Water

*the trees stand in the water that drowned them*

**Where and when.** The Drowned Wood, any time; best at dusk and at night, when the big fish move.

**Play.** Fishing from the beaver dam, among the drowned trees.

1. **Cast.** Hold to swing the rod back, and let go to cast. The further out, the deeper the water
   and the bigger the fish, but the closer to the drowned trunks.
2. **Wait.** The bobber sits on the black water, and the lantern light lies on the ripples. Nibbles
   twitch it; a real bite pulls it under. Strike on the real bite. Strike on a nibble and it's gone.
3. **Play the fish.** Hold to reel. The line's strain shows as a bend in the rod: ease off when it's
   too tight or the line snaps. The fish runs left and right; lean the other way to steer it clear of
   the drowned trunks, or it wraps the line round one and you lose it.

Each kind fights its own way, and some come only at certain hours: bluegill and pumpkinseed in the
shallows, yellow perch, largemouth bass, bullheads on the bottom after dark, a northern pike that
runs and runs, and, very rarely, a muskellunge. Every fish goes back into the water.

**The haunting.** The heron that never moves is still standing in the shallows when you land your
biggest fish of the night. Look again and it has one too, the same size.

**Keepsake.** A field-guide page: a sketch of each kind you've caught, with your biggest's length.

**Together.** Tonight's biggest fish here, as a length, with no name.

**As built** (`frontend/src/woods/games/fishing.js`). A side view, a cross-section of the beaver
pond: the dam and you on the left, the drowned trunks standing up out of the water, and their
branches under it (today's trees, the same for everyone). Hold Space to swing the rod back and
release to cast; ↑↓ raise and lower the bait. Fish come out of the murk near the bait's depth; a
tap with nothing biting jigs the bait. In the fight you hold to reel against a strain meter, and ↑↓
raise or lower the rod to steer the fish over or under the branches (a side view, so up and down
rather than left and right); brushing one starts it wrapping, and you have a moment to steer off.
The kinds go by depth and by the woods' own hour: bullheads only after dark, bass more at dusk and
night, muskellunge about one fish in seventy in deep water. A session lasts until the lantern burns
down (2½ minutes); the score is your biggest fish in tenths of an inch (cap 600), shown as a length.
The keepsake page sketches each kind you've caught; the journal line beside it gives your biggest.

**Field note.** Muskellunge are called the fish of ten thousand casts.

### 19. Fiddleheads

*ferns crowd the hollow between the roots*

**Where and when.** Fern Hollow, any time.

**Play.** New fronds come up among the roots as tight curls (fiddleheads) and unfurl. Touch each
one at the moment it's fully open to shake its spores loose in a little cloud of light. Touch too
early and it curls back up; too late and it withers. Five withered and the round is over. Tap a
frond, or point at it with the arrows like a compass (↑ is the top one, ↑ and → together the top
right, and so on); Space touches the one in the middle.

Each kind of fern unfurls its own way. Ostrich ferns are steady. Bracken unfurls quickly and is open
only briefly. A cinnamon fern opens its green frond, then a rust-brown spore stalk rises beside it a
beat later; touch the stalk once it's up, not the frond. Now and then a pale fern comes up that
curls the wrong way: it opens, folds shut, and opens again, and only the second time counts.

The air turns slowly round the hollow, one way or the other (motes drift round over the moss), and
the spores you shake loose drift on it to the next spot round. An empty spot there sprouts a new
fiddlehead; a frond still coming up opens sooner. A frond set going by the last one's spores is part
of a chain, and each in a chain scores more, so the order you touch them in matters. The pale fern's
spores go the wrong way round.

Ten days of spring, each with a number of fronds to open (eight on the first day, then two more
each day). Between days the hollow fills in: grown ferns spread round the rim, and sporelings come
up where spores fell with nowhere to go. Days 1 and 2 have four spots and only ostrich ferns; bracken
comes on day 2, cinnamon ferns on day 3, the pale one on day 4. From day 3 there are eight spots round
the rim, and from day 5 one in the middle too. Each day they unfurl quicker and stay open less, they
come in rings and runs round the hollow, and from day 6 the air turns back the other way now and
then. By the tenth day the hollow is full.

**The haunting.** Once, a fiddlehead unfurls into a small pale hand, waves, and is a frond again.

**Keepsake.** A pressed frond for your best round, spotted with spores along its underside.

**Field note.** Ferns never flower. They spread by spores, from the undersides of their fronds.

### 20. The Lamplighter

*the trees stand in rows into the mist*

**Where and when.** Veilwood, at dusk or night.

**Play.** A row of lamps runs down the avenue on their posts, and pale walkers come slowly out of
the mist at either end and walk it, one after another. You're a shade with a small flame: keep the
lamps lit ahead of them. The lamps burn down, and the mist drifting along the avenue dims them
faster. A walker that comes to a dark lamp stops, and starts to fade; light it in time and it walks
on. One that makes it to the far end goes on into the trees (30, or 20 if it ever had to stop).
Lose three to the mist and the night is over. Lamps nobody's near can wait, so you're always
choosing which lamp matters now.

You glide quickly, with a little drift, and any lamp you pass through flares back up; there's no
stopping and no button. Space flits you a little way along in an instant (or tap twice on a phone),
lighting the lamps on the way and scattering the mist there; then you're thin for a moment and
can't flit again. Mist drags at you while you glide through it.

At first one walker comes at a time, from the same end, and a lamp left alone lasts ten seconds.
Then more walk at once, up to five, from both ends and at different paces; lamps last only five
seconds; walkers fade sooner in the dark; and from about half a minute in, gusts come through the
trees and snuff two or three lamps together, with a moment's warning.

Nobody says who the walkers are.

**The haunting.** At the far end of the avenue a lamp you never lit is burning. It goes out when you
reach it.

**Keepsake.** A small flame for each walker you lit the way for, on your best night.

**Field note.** Fog fills low ground first, because cold air sinks.

### 21. The Last Planks

*the needles turn gold, then let go*

**Where and when.** Tamarack Fen, any time.

**Play.** The boardwalk gives out, and the rest of the way is hummocks of sphagnum moss in black
water. Each one sinks slowly while you stand on it, and rises again once you've stepped off. Hop
hummock to hummock (the arrows, or tap beside you) to the far tamarack, picking cranberries on the
way. Some hummocks are firm, some soft, and some only look like hummocks. Make it across and the fen
goes on, harder. Go in the water and you climb back onto the boardwalk, wet, and try that crossing
again; the third time, the round is over.

Some of the moss floats. From the second crossing, a clump or two drift slowly along their row and
back, carrying you with them; they never carry you off. From the fourth, whole rows of loose moss
drift one way on a current (faint ripples show which), coming round again from the other side; ride
one too long and it carries you off into the dark. Further on there are more floating rows, quicker,
though never two side by side. Floating moss bears you a little longer than a rooted hummock, and
where the way across meets floating moss there's a grassy tussock that holds you while you wait for
a clump to come by.

Every cranberry can be reached, and you can always go on across from it. Pick every one on a
crossing before you reach the far bank for a bonus (50, on top of 15 each).

**The haunting.** Wet footprints appear on the hummocks just ahead of you, then fade.

**Keepsake.** Your fastest crossing, drawn as a line of steps over the water.

**Field note.** Sphagnum moss can hold many times its own weight in water.

### 22. Top of the Stone

*the ice carried it here, and never came back for it*

**Where and when.** The Carried Stone, any time.

**Play.** Climb the glacial erratic with the arrows (or hold a finger where you want to go),
anywhere the rock is rough. A small stamina wheel beside you drains as you climb, quickest going up
and slowly while you hang still. Ledges are where you get your breath back; moss on the face gives
you a mouthful once, and is scuffed after. Space (or a double tap) leaps you a little way, for a
lot of breath. Patches polished smooth by the ice can't be held, so go round them or leap past. Run
out of breath and you let go, slipping back to the last ledge you rested on; three slips and the
climb is over. Reach the top and there's a taller stone, today's next.

As the stones get taller (from about two screens high to five), the ledges are further apart and
there's more smooth rock. Lichen patches can be held, but come away if you stay on them a moment;
from the second stone, wet streaks sap your breath twice as fast; from the third, pebbles rattle
down from above (a puff of dust warns of each, and one that hits you costs a lot of breath); from
the fourth, gusts lean on you from one side, pushing you along and tiring you. The stone is slicker
after dark. Every stone can be climbed: each stretch between ledges has a clear way up, and moss
enough along it, with breath to spare even on wet rock at night.

**The haunting.** At the top there's a handprint in the lichen, exactly the size of yours.

**Keepsake.** Your route up the stone you got furthest on.

**Field note.** The ice carried some boulders hundreds of miles from the rock they broke from.

### 23. What the Wind Uncovers

*the dunes buried these trees, and gave them back*

**Where and when.** Ghost Forest, any time.

**Play.** You're the wind along the shore, seen from the side: the lake on the left, the beach and
the dune, and behind it the ghost forest's silver trees. Storms come in off the lake one after
another, each pushing the water higher, with a little less calm before each. Build the dune before
they come: move along the shore (the arrows, or tap), hold Space (or a finger) to gather sand as you
sweep, and let go to let it fall. Sand slumps to its own slope, so a tall dune has to be a wide one.
The storm's waves eat at the dune's face and carry the sand out into the lake; if the water gets over
the top, it pours into the forest. Hold a storm and it scores (100 times its number); three floods
and the round is over. In the calm, the lake washes sand back up the beach, and brings new sand.

Beach grass sprouts on sand left alone for a few seconds and holds it: grassy sand stands steeper
and the waves take it more slowly. Gathering sand from under grass tears it up, so the best dunes
are built early and then left to grow over before the storm. Two pieces of driftwood lie on the
beach: sand you carry over one partly drops in the shelter behind it, and sand piled on a log stands
steeper. Storms push the logs inland.

Buried in the sand are Petoskey stones, old glass worn smooth, and the silver roots of buried trees.
Take the sand off one (above the water) and it's yours (30, 20 and 10), but take the sand from where
it can be spared. Each storm turns the sand over and buries a few more.

**The haunting.** Once, the wind uncovers a line of footprints going into the dune, and fills them
in again.

**Keepsake.** A Petoskey stone, its six-sided pattern drawn from your score.

**Field note.** Petoskey stones are fossil coral from a warm sea that covered Michigan about 350
million years ago.

### 24. The Way Out

*the cedars grow crooked, and the smoke can't find its way out*

**Where and when.** Cedar Tangle, any time.

**Play.** You're a wisp of smoke from the hearth, rising through the tangle. Lean left and right to
drift through the gaps between the crooked branches, and hold to rise faster (though you thin out
faster too). Draughts push you about, and every brush with a branch thins you more. Get out to the
open sky.

**The haunting.** When the smoke gets out, for a moment it takes a shape against the sky, and is
gone.

**Keepsake.** The shape the smoke made.

**Field note.** Some white cedars on the cliffs of the Niagara Escarpment are more than a thousand
years old.

### 25. Upstream

*water falls where the hemlocks keep it dark*

**Where and when.** Hemlock Falls, any time.

**Play.** You're a brook trout at the foot of the falls, and the falls go on up as far as you can
leap. ← → aim your leap (or hold a finger where you want to go); hold Space to gather strength, and
let go to leap. Land in the next pool up, or further if you can; fall short and the falls sweep you
back down a pool. Hit the rocks either side and you're knocked back to the pool you leapt from.

Higher up the pools are further apart and narrower, and things wait for you. From the fourth pool,
hemlock branches hang out over the falls, to leap over or under; from the twelfth, eagles glide back
and forth across the spray; from the twenty-second, black bears stand on the banks and swipe at
anything that leaps past them (they raise a paw first). A branch, an eagle or a bear knocks you back
to the pool you leapt from; three knocks and the falls carry you away. Every tenth pool is a still
one, where you get a little strength back. Every pool can be reached from the one below, the rocks
and branches allowing; eagles and bears are a matter of timing.

**The haunting.** A pale trout leaps beside you, always one ledge ahead.

**Keepsake.** The highest you climbed, marked on a sketch of the falls.

**Field note.** Brook trout need cold water, and the hemlocks' deep shade keeps a stream cool.

### 26. By Northlight

*the north shows its lights here, some nights*

**Where and when.** Northlight Heath, at night.

**Play.** Bring the northern lights over the heath. Three dials shape the sun's wind as it reaches
the earth: its speed, how thick it is, and which way its magnetic field leans, north or south (↑ ↓
choose a dial, ← → turn it, or drag one). Only a wind whose field leans south gets a real hold on
the earth's own field, and the better the hold (and the faster the wind) the further south the ring
of lights spreads. Too little and the curtains sit low on the north horizon; too much and they slide
past, away to the south. Keep them overhead, bright and clear, long enough before dawn and the night
is yours (a faint mark beside each dial shows where the wind actually is, as it drifts).

Each night asks for longer overhead in a narrower patch of sky, and the sun gets restless: from the
second night a burst arrives (you're warned) and quickens the wind; from the third the sun's field
turns north for a while; from the fourth clouds cross the heath, and the lights don't count behind
them; from the sixth, energy stored up in the earth's field lets go all at once and the lights surge
south. From the fifth night some nights ask for a colour: the faster the wind, the deeper it reaches
into the air, and the colour depends on the depth (red high up from a slow wind, green lower, violet
at the hem from a fast one). The first night you miss ends the run. On nights the aurora is out over
the woods, the lights come a little more easily.

**The haunting.** Old stories say the lights are the dead, dancing. Once, when you hold them just
right, the curtains stoop low over the heath, as if looking for someone, and rise again.

**Keepsake.** A strip of sky, with a curtain for each night the lights came over.

**Field note.** The northern lights are the sun's wind meeting the upper air, sixty miles up and
higher. They come south when the wind's magnetic field points south, against the earth's (in the
real terms: a southward Bz, a faster solar wind, and a higher Kp index).

### 27. Let Go

*the milkweed is letting go of its seeds*

**Where and when.** Seedsilk Meadow, any time.

**Play.** You're a milkweed seed in a split pod. Let go when the wind gauge is high (Space or a tap),
then ride it down: ← → lean your silk to go faster or slower, ↑ spreads it to float, ↓ (or holding
Space) draws it in to drop. A seed is heavy enough now that every flight comes down; spread silk
brakes a dive quickly, and your shadow on the ground shows where you're heading. Warm air rising
off the meadow lifts you.

Each seed has a marker stone out in the meadow, with bare ground always just beyond it. Land softly on
bare ground past the stone and the next seed's stone is further out (scoring 100 times the seed's
number, and a point a pace past the stone). Come down in the tall grass, short of the stone, too
hard, or knocked out of the air, and that seed is gone; the pod has three.

Further out, the warm air thins and the sky gets busier: spider webs and crows from the start, then
cool downdrafts that push you down, thistles standing up out of the grass to snag a seed flying low,
swallows sweeping in fast from ahead in long dips, and passing showers (a low cloud, and rain under
it) that weigh your silk down.

**The haunting.** Another seed drifts beside you the whole way, and lands exactly where you do.

**Keepsake.** A map of your seed's flight.

**Together.** Where seeds landed tonight, little milkweed shoots show in the meadow for everyone.

**Field note.** One milkweed pod can hold a couple of hundred seeds, each with its own silk.

### 28. Whispers

*the beeches keep their dead leaves, and whisper*

**Where and when.** Whispering Beeches, any time.

**Play.** The beeches whisper a pattern: the leaves rustle in one tree after another, round the
grove, each with its own soft note. Repeat it, tree by tree. It grows a tree longer each time and
quicker, and sometimes two trees whisper at once.

**The haunting.** Once, the beeches whisper back the last pattern you got wrong, perfectly.

**Keepsake.** Your longest pattern, carved as marks in grey bark.

**Field note.** Nobody is quite sure why young beeches keep their dead leaves all winter.

### 29. Echo

*the ground fell in here, and a cold wind comes up*

**Where and when.** Coldbreath Sink, at dusk or night.

**Play.** You're a bat flying on down the cave under the sink, seen from your own eyes, and it's
black. Tap Space to click: the rock close by lights up as a scatter of points where the echo touches
it, nearest first. Hold Space to call: the cave lights up far ahead. (On a screen: tap to click,
double tap to call, hold a finger to steer.) The points fade, but stay where they were in the cave,
so you fly on by what you last heard; sound doesn't go through rock, so a bend hides what's round
it. ← → ↑ ↓ steer.

Catch moths by flying into them. They have ears: a click warns only the nearest, a call most of what
it shows you, and a warned moth dodges for a while. And an echo shows a moth where it was when the
sound reached it. So find one with a call from far off, then close in on it in silence. Calling takes
breath (a little for a click, a lot for a call), and it comes back slowly. The cave twists more and
narrows the deeper you go, with stone hanging from the roof and rising from the floor, and you fly
faster. Knock against the rock and you're pushed back toward the middle (and the knock lights the
rock around you a little); three knocks and you flutter back out.

**The haunting.** Now and then, an echo comes back from something hanging in the dark. Call again
and there's nothing there.

**Keepsake.** The shape of the cave you mapped by echo.

**Field note.** A bat finds its way in the dark by listening to the echoes of its own calls.

### 30. Foxfire: Threads in the Log

*the fallen logs glow green in the dark*

**Where and when.** Foxfire Clearing, at night.

**Play.** A great fallen log lies in the clearing, its wood rotten and dark, and you're a thread of
honey fungus growing through it, seen from above. The wood you pass through glows: foxfire. You never
stop growing; the arrows turn you (never straight back on yourself), or tap to the side of your tip.
Grow into the log's edge, a knot, or anyone's glowing wood (your own too) and your thread stops. Damp
patches send you on twice as fast for a few steps. The last thread still growing takes the round
(and 20 more); every thread scores the wood it lit. Rounds follow one another.

**Together.** Played live: everyone in the clearing grows through the same log, the same rounds, run
by the server (as Runebreak and Toadstool Hop are). Whoever opens the game during the countdown
grows in that round; anyone coming mid-round watches, and grows in the next. When there are fewer
than three threads, wisps grow threads too (they steer for open wood, and don't score). Tonight's
best here is kept, as the others are.

**The haunting.** Once, a pale thread no one is growing creeps through the dark wood toward yours,
stops just short of it, and fades. It isn't in the log; nobody else sees it.

**Keepsake.** A thread of foxfire as long as your best, with a mark if that round was yours.

**Field note.** Foxfire is the glow of honey-fungus threads in rotting wood.

### 31. Call and Answer

*something answers from the next ridge over*

**Where and when.** Howling Ridge, at night.

**Play.** A howl comes from the next ridge: it rises, falls and holds. Howl it back. Hold the button
to howl, and move up and down to follow its shape. The closer you match it, the more ridges answer.
The howls grow longer and more winding.

**The haunting.** After your best howl, an answer comes from out over the lake, where there's no
ridge at all.

**Keepsake.** Your truest howl, drawn as a line.

**Together.** Shades on the ridge at the same time hear the same howl, and if they answer it
together, more ridges answer them.

**Field note.** A wolf's howl can carry for miles on a still night.

---

## The minor landmarks

### 32. The Rubbing

*furred with moss, and older than the paths*

**Where and when.** The Standing Stone, any time.

**Play.** Rain in the grooves. The old stone's face is worn into squares, each with a length of
groove cut into it, straight or bent. Rain gathers in the cup at the stone's top, and when the cup
is full it spills down into the grooves. Pick a square (arrows, or point) and turn it (Space, or a
tap) so the water runs through every rune on the stone before it runs off. Each rune glows as it
fills. Water never runs uphill, only down and along. The runes are cut too deep to turn, moss holds
no water, and a square the water has run through stays as it is.

Each stone is bigger, with more runes and more moss, and the water runs faster, though the cup
always takes long enough to fill for you to read the stone. Tip the cup early for a little extra, or,
once the water's running, make the rain come harder for double. The first stone left with a rune
still dry ends the run. The runes are the woods' own, and never explained.

**The haunting.** There's a hole worn right through the stone, and the woods show dark through it.
Once, on an early stone, something looks back through it. Look at it, and it's gone.

**Keepsake.** A rubbing of the last runes you filled: charcoal over paper, the cut lines left pale.

**Together.** Today's stones are the same for everyone.

**Field note.** Rain is very slightly acidic: over the centuries, it softens the edges of even
granite.

### 33. The Cache

*wide enough to sit inside, out of the wind*

**Where and when.** The Hollow Oak, any time.

**Play.** You're a squirrel, and it's autumn: the acorns are out at the ends of the oak's
branches. Run out along the limbs (← →), jump the gaps (↑, or Space), hang on at the tip and hold
Space to gnaw an acorn free, then carry it home to the hollow in the trunk (climb with ↑ ↓). The
gnawing keeps its progress if you let go, but you can't duck while you gnaw.

Each day is a new tree: more acorns, further out (more jumps), on tougher stems, and the days draw in
from daylight to dusk to night. More comes hunting:

- **The hawk** (from day 2): its shadow crosses first, then it stoops at where you are. Duck (↓).
- **The pine marten** (from day 3): comes along your branch. Jump it, or get off the branch.
- **Rat snakes** (from day 4): lie still along branches. Don't run into one; jump over.
- **The owl** (from day 5, as the light goes): no shadow, only its eyes in the leaves for a moment
  before it drops. Duck.

On the trunk you're safe: nothing comes for you there. Caught (or fallen to the ground) three times
and the run is over; an acorn you were carrying drops where you were.

**The haunting.** Once, on an early day, back at the hollow, there's an acorn in the cache you never
brought. It has a tiny face carved in it. The next day, it's gone.

**Keepsake.** The acorns in your cache (and the carved one, if it came).

**Together.** An acorn dropped when something catches you stays where it fell on today's trees; the
next shade might find it there, and take it home for a bonus.

**Field note.** Squirrels forget many of the acorns they bury, and that's how new oaks are planted.

### 34. Keep the Candle

*someone still keeps one candle lit*

**Where and when.** The Little Shrine, at night.

**Play.** The shrine's one candle gutters in the wind. Cup your hands round it: move them left and
right to shield the flame from gusts, which come from either side, and shoo the moths away before
they reach it. Keep it lit as long as you can. The gusts come quicker and from both sides at once.

**The haunting.** When it finally goes out, it lights again by itself a moment later.

**Keepsake.** A candle, burned down as far as your best night.

**Field note.** A candle flame is hottest at its faint blue edge, not in its bright yellow middle.

### 35. Under the Log

*soft with moss, and full of small lives*

**Where and when.** The Fallen Oak, any time.

**Play.** A rush of tiny games, each a few seconds long, with one word to go on:

- **JUMP!** You're a pale cave cricket, and a black wood beetle is hunting you. Jump it as it comes.
- **ROLL!** Tap fast to heave the log over before the time runs out.
- **CUP!** Get your hand over the red eft and tap. Gently: a hold is a grab, and it slips away.
- **COUNT!** The log lifts for a blink. How many beetles were under it?
- **FIND!** A salamander the colour of the litter; only its spots blink. Tap it.
- **EASE IT DOWN!** Hold to lower the log, but not onto the slug. Let it all the way down once it's
  out.
- **HUSH!** A wood frog is asleep on the moss. Don't touch anything.
- **RIGHT IT!** A beetle on its back, rocking. Press the way it's leaning to tip it over.
- **MOSS!** Move the loose moss back over the torn patch, and press it down.

They come in a shuffled order, and every four, they come faster (up to twice as fast). Every eighth
is a longer one: roll the log and catch everything that scatters, gently, before more than two get
away. Clear it and you get a life back. Miss four and the run is over. Arrows, Space, or a tap or
drag do everything.

**The haunting.** Once, under the log, is a small carved figure. When you roll it again, it's gone.

**Keepsake.** A field-guide page of everything you've met: the five under the log, the frog and the
cricket.

**Field note.** A rotting log can be home to hundreds of kinds of living things.

### 36. The Wishing Well

*still holding water, and the moon in it*

**Where and when.** The Old Well, any time.

**Play.** Down the well, as a shade: it goes deeper than any well should. Fall between the mossy
walls (← →), land on the old ledges, and jump from them (Space or ↑; ↓ drops through one). In the
air the same button fires **wishlight**: a burst of pale light straight down that slows your fall
and hits whatever's below; hold it to keep firing and hang in the air. You carry only a few (four,
then more as you go deeper); landing on stone, or on something's back, fills them again.

What lives in the well:

- **Spiders** on their silk, bobbing. Stomp them, or light them.
- **Bats**, flitting across, and swooping at you once you're near. Stomp or light.
- **Crayfish** on the ledges, claws up. You can't land on one: light it (twice), or go round.
- **Pale hands** reaching from the cracks as you pass. You can't stomp them: light them, or keep to
  the middle.

Lighting or stomping things in a row, without touching stone, earns a bonus. Old coins glint in the
cracks and on ledges (other people's wishes); hug the wall to take them. Every stretch ends at a
still pool: sink through, rest a breath (a heart back, your wishlight full), and below it the well
goes on, longer, darker, more alive. Deep down you see mostly by your own glow and your wishlight.
Four hearts; the score is a point a metre, plus the wishes and what you lit or stomped.

**The haunting.** Once, as you break through one of the first pools, there's a face under the
surface, looking up at you. Then it's only water.

**Keepsake.** How deep you went, and the wishes you brought back.

**Together.** Tonight's wishes: the coins every shade brought back up, as a tally on the well's rim.

**Field note.** A well has to reach below the water table, where the ground stays wet all year.

### 37. Through the Gate

*a stone arch, standing alone*

**Where and when.** The Gate to Nowhere, any time.

**Play.** Played out in the woods, not on an inset screen. The arch is real stone now, standing a
different way each day. From its front it's only an arch: walk through, and you've walked through an
arch. From its back, the opening shows somewhere else: **the Far Bluff**, a sandstone promontory
over a river valley (like Starved Rock's), half a year and half a day away. Its sky is the real sky
of that moment (the true Sun, Moon and stars), and its season is that season: on a December night in
the woods, it's a June morning over there.

Walk through and you're there, alone (no one else is). White pines and red cedars, bur oaks and
redbuds, buff sandstone; out at the tip, the drop, and far below the river with its wooded islands
and sandbars, the far bluffs along the horizon; in a canyon cut into one side, the falls. All four
seasons: summer greens; autumn's gold and rust; winter's snow, the cedars bronzed, the river frozen
and the falls an ice column; spring's redbud blossom. Turn round and, through the gate, the woods at
their own hour.

Each visit there's **one thing to find**, of that season (and some only by night): bloodroot, a
redbud twig, a morel, a luna moth; wild columbine, a blue jay's feather, wild strawberries, a firefly;
a sumac leaf, a bur oak acorn, bittersweet, a barred owl's feather; an icicle, an eagle's feather,
cedar berries, frost feathers. Carry it back through the gate and it changes as it crosses: the
flower dried and pressed flat, the icicle only a drop of water, the firefly's light gone out, the
sumac leaf green again, the feather warm.

Walk back through the bluff's gate and you're in the woods again. Or step off the edge: you fall,
turning, the sandstone streaming up past you, into mist, and you're standing in front of the gate,
as if you'd never left (with whatever you were carrying).

**The haunting.** Now and then, looking back through the gate from the bluff, a shade stands on the
woods side, just where you stood, looking in. Look away and back, and nothing.

**Keepsake.** A page of every kind you've ever brought back through the gate.

**Field note.** Sandstone bluffs like these were laid down as sand on the floor of a shallow sea,
some 450 million years ago.

### 38. The Moving Paths

*its arms have weathered blank; the paths here move*

**Where and when.** The Blank Signpost, any time.

**Play.** In the spirit of Pipe Dream. A walker with a lantern comes into the clearing through a gap
in the trees and waits a little (ten seconds on the first clearing, a second less each one after,
down to six); the ground ahead is bare. Lay path pieces in front of it (straights, bends and
crossings, drawn from a short pile) to lead it round the signpost and out by **the way out**, a gap
glowing in the trees on the far side. Every piece it walks counts, so the long way round pays; a
crossing walked both ways counts more. Each crossing is a little footbridge (planks and rails) over
the path beneath, so you can see the walker goes straight on, over or under. Once your path reaches
the way out, tap the walker (or Space with it picked) to hurry it out, for a little more. Nothing you
lay moves by itself.

Clearing by clearing: from the third, the walker may come in on any side and leave by another, and
boulders and old stumps stand where nothing can be laid. And the ground changes its pace: **mud**
(from the 2nd clearing) and **mist** (4th) slow it; a **slope** (3rd) and the **cold spots** (5th),
where something was buried long ago, hurry it. There's always a way through. Three walkers: a
clearing you don't get out of costs one, and you try it again.

**The haunting.** Now and then, someone comes the other way along your path, a pale traveller with a
cold blue lantern. They pass through your walker, and are gone. And when your last walker stops, the
blank signpost shows a word for a moment: the name of somewhere that isn't on any map.

**Keepsake.** The path you laid, on your last clearing, and how many you crossed.

**Field note.** Many old roads began as deer trails, which follow the easiest ground.

### 39. Stillness

*weathered grey, facing nothing in particular*

**Where and when.** A Quiet Bench, at dusk or night. *In the woods.*

**Play.** Sit on the bench and the view stays where it is. Keep still. While you wait, the woods go
about their business in front of you (a hare, a deer at the edge of the trees, a fox, an owl on a
branch), just to watch. Keep still for a while (fifteen seconds) and the fireflies rise out of the
grass and gather into pictures, one after another: a tale, told in light, in pictures only, about two
minutes long. Each picture holds a while, then the lights drift into the next. Turn your head and
they scatter into the grass; sit still again and they rise and go on from where they were.

The tales are four stories of the western Great Lakes peoples, each as it has been shared publicly
by the nation's own people or a public body working with them, and credited (tales.js):

- **Sleeping Bear**: Anishinaabe (Michigan), as shared by the National Park Service at Sleeping Bear
  Dunes. A mother bear and her two cubs swim the lake from a fire; the cubs are lost and become two
  islands; she lies on the shore, a dune, watching them still.
- **The Serpent of the Wisconsin River**: Ho-Chunk (Wisconsin), as shared by the Lower Wisconsin State
  Riverway Board. A great spirit as a serpent journeys from the northern forests toward the sea; water
  fills his trail, his tail makes lakes, and at the Dells he forces his way through the stone.
- **The Gift of the Maple**: Ojibwe (Minnesota), as told by Anton Treuer. A starving man in the spring
  woods calls out to the Creator; misaabe comes, cuts his own leg, and becomes a great maple, his
  blood the sweet sap.
- **The Great Bear of the Menominee River**: Menominee (Wisconsin and Michigan), as told by Dave
  Grignon in PBS Wisconsin's Tribal Histories. The Great Bear comes up out of the river's mouth, calls
  down an eagle, and going upriver they meet the moose, the wolf and the crane: together, the clans.

The same tale for everyone on a given night, all year. The pictures follow those tellings as
closely as outlines can, and add nothing to them.

**The haunting.** Only while you wait, never during a tale: someone sits down on the bench beside
you. When you turn to look, there's no one.

**Keepsake.** A page in your journal for the tales you've sat through: each one's last picture, in
firefly light, and whose story it is.

**Field note.** Sit still in the woods for twenty minutes and the animals start going about their
business again.

### 40. The Carillon (was The Bell Rope)

*a bell hangs from a bough; no one rings it*

**Where and when.** The Bell Oak, any time.

**Play.** Eight bells hang along the old oak's boughs, low and broad to high and small, a scale from
C to C, each in its own metal (bronze low, silver high), and below them the wooden levers of a
carillon's keyboard. Play them however you like: 1 to 8 (or Z to the comma key), tap the levers, or
← → and Space. Nothing is ever wrong.

But tonight's tune is written in the stars. Across the sky are eight faint lines, one for each
bell's note (each marked at the edge in its bell's metal), and five to seven brighter stars sit on
them. Read them left to right and play them: the stars light one by one as you get the tune's
beginning right, and go out if you stray. Play the whole tune and every bell in the oak peals out
(rounds, high to low, twice, then the deep bell and the chord), the stars join into a constellation,
and the tune goes in your journal. The same tune for everyone, each night.

**The haunting.** Sometimes, after the peal, tonight's tune comes once more: faint, from far off in
the woods, played by no one.

**Keepsake.** The tunes you've found, each written as stars on a little staff, with its night.

**Together.** Tonight's tune in the stars is the same for everyone.

**Field note.** A carillon's bells hang still: only their clappers move, pulled by wires from a
keyboard of wooden levers.

### 41. Ribbon Toss

*tied all over with faded ribbons*

**Where and when.** The Wishing Tree, any time.

**Play.** You stand under the old tree, looking up into its bare crown against the stars. Your
ribbon is in your hand, a pebble knotted in its end. Press on it, draw it back and flick it up (or
aim with ← →, set how hard with ↑ ↓, and throw with Space, following a faint arc). Up it goes, smaller
as it rises, the ribbon fluttering behind. It flies past the low boughs on the way up; where it tops
out over a bough, it wraps round and stays. The higher, the better the wish. Throw straight up and
it strikes the trunk. The wind sways the boughs, and an old ribbon hanging where it tops out knocks
it back down. Five throws.

**The haunting.** When you look up, one of the old ribbons is hanging against the wind.

**Keepsake.** Your ribbon's colour, and how high it reached.

**Together.** Ribbons tied tonight stay on the tree in the woods, for anyone passing.

**Field note.** Cloth that rots away is kindest to a wishing tree. A tight ribbon can strangle a
branch as it grows.

### 42. Owl's Glide

*something up there watches, and does not blink*

**Where and when.** The Owl's Pine, at night.

**Play.** You're a great horned owl, hunting from perch to perch till first light. Each stretch of
woods ends at a dead snag: glide there and land on it to rest, then fly on. Gliding loses height; a
flap wins it back, but each flap costs a feather's strength, and the mice near you hear it and sit
up to listen. When a mouse is in reach, the owl turns its head and looks at it: press ↓ and it
swoops down onto it, talons out (unless the mouse was listening, and runs). Each mouse gives you
strength back, and you climb away with it. Six stretches, each harder than the last: pines, then
dead snags and low boughs to thread; a moonlit clearing, where your shadow on the bracken scares the
mice if you fly low; a fox hunting the same bracken, which snaps at you if you take its mouse; mist,
where you only hear the mice. Come down short of a snag, or into a tree, and the night ends. The last
snag is at first light.

**The season.** The woods follow the real one: rust bracken in autumn, snow in winter (the mice run
under it, so you see the snow stir, and the owl plunges in), fresh fronds in spring, green bracken and
fireflies in summer.

**The haunting.** Crossing the moonlit clearing, the shadow on the bracken below isn't quite yours:
bigger, its wings raised and slowly beating while yours are still. Then it's yours again.

**Keepsake.** The night's six snags, the ones you reached, and the mice you caught; first light, if
you saw it.

**Together.** Tonight's six stretches are the same for everyone.

**Field note.** An owl's soft-fringed feathers make its flight almost silent. In winter it hunts by
ear, and plunges through the snow onto mice it cannot see.

### 43. Be the Scarecrow

*still keeping a field the woods took back*

**Where and when.** The Scarecrow, at dusk. *In the woods.*

**Play.** Step inside the scarecrow and look out through its eyes, over the old field. Pale things
come out of the trees: tall, thin, with nothing for faces, walking slowly toward you. Turn (← →) to
face them, and shake (Space) to drive off the ones in front of you, once they're near. A shake at
nothing leaves the straw slow to settle, so spinning round shaking all the time does no good. Seven
waves, each faster and from more sides, each bringing a new kind in: low, quick ones through the
stalks; tall ones that take three shakes, falling back each time; the still one, which only moves
while you aren't looking at it (turn your back to let it come, then turn and shake); and one that
parts in two. You hear the ones behind you in the dead stalks, from their side, and the crows sitting
about the field burst up, wings clattering, as one passes. When one reaches you it walks through you,
in a cold pale wash. Three through, and the night is theirs; hold all seven and the field is kept.

**The haunting.** After you step out and walk away, a pale thing walks along the treeline beside you,
at the edge of your sight, keeping pace. Turn to look at it, and it isn't there.

**Keepsake.** The waves you held, and how many you scattered.

**Together.** Tonight's seven waves are the same for everyone.

**Field note.** Crows can recognise a human face, and remember it for years. They know, too, when
something is wrong in a field.

### 44. Seven Birches

*seven birches in a circle, white as bone*

**Where and when.** The Birch Ring, any time.

**Play.** A pale thing slips behind one of the birches. Then the shadows move round the ring, and the
birches seem to change places. Which one is it behind? Keep watching and point. Each time, the
shadows move faster and longer.

**The haunting.** Sometimes, for a moment, there are eight birches.

**Keepsake.** Your longest run of right guesses.

**Field note.** Birch bark is white with betulin, which reflects the sun and keeps the trunk from
overheating in winter.

### 45. Stepping Stones

*a crossing on the stream*

**Where and when.** The stream's stepping-stone crossings, any time. *In the woods.*

**Play.** On the real crossing, in the 3D woods: the current pushes the stones about, sliding them up
and down the stream. Hop from stone to stone (Space), timing each hop to when the next one swings
close. Your stone rocks under you: lean against it (← →) or you lose your balance, and the longer you
stand the worse it rocks. Each crossing the stream rises: the stones swing wider and faster, a mossy
stone turns up (land on it and you start to slide: hop off before you do), later a stone that dips
under the water now and then (bubbles, a shudder, then it's gone a moment), and logs come down the
current (heard first, splashing from their side; one that reaches your stone knocks you off, unless
you hop as it comes). Pick up whatever the stream has left on the stones. Fall in, and you're swept
down the stream a while, bobbing, and wash up on the bank: that's the round, and you walk on from
where you washed up.

**The haunting.** Swept down, now and then, faint lights glimmer in the water beside you, as if
lanterns lay on the streambed. They're gone when you wash up.

**Keepsake.** Your best run across and back.

**Field note.** A stream moves its stones most in spring, when the snowmelt runs high.

### 46. A Night in the Ring

*pale caps in a perfect circle*

**Where and when.** The Mushroom Ring, at night. (Toadstool Hop, once the ring's game, moved to
Dimwater Reach's pool.)

**Play.** The old stories say that whoever steps into a fairy ring and dances comes out a year and a
day later. Step into the ring and remember the night: which moon it is, and the moon's shape. Then
time outside runs wild: nights and days flicker past, the moon waxes and wanes, and the woods turn
through the year's twelve moons, each with its own look: the Wolf Moon's deep snow (and a wolf at the
treeline, by night), the Snow Moon's snowfall, the Worm Moon's thaw, the Pink Moon's phlox, the
Flower Moon's meadow, the Strawberry Moon's berries and fireflies, the Buck Moon's stag, the Sturgeon
Moon's haze, the Harvest Moon low and orange over gold grass, the Hunter's Moon's falling red leaves,
the Beaver Moon's frost on fallen leaves, the Cold Moon's first snow. Step out (Space, or tap) when
it all comes round again: the same moon, the same shape of the moon, and dark. In the ring a year is
exactly twelve moons, so that happens once a year, on one night. Too soon or too late, and the time
you're off is lost. Five nights, each stepping in under another moon, the dance quicker each time.

**The haunting.** Now and then, stepping out, your lantern stands where you set it down at the ring's
edge, rusted through as if it had lain there for years. Then it's your lantern, just as you left it.

**Keepsake.** Your five nights, as moons: bright for each you came home on.

**Together.** Tonight's five nights are the same for everyone.

**Field note.** A fairy ring is one fungus, spreading out underground a little each year; its
mushrooms come up round the edge. The moons' names come down from Native American, colonial and
European ways of keeping the year.

---

## As built: 19 to 46

All in `frontend/src/woods/games/`, one file each (the file name is the game's id, mostly). They
follow their designs; where they differ, or where a choice had to be made:

- **19 Fiddleheads.** Eight spots round the hollow: ← → to move round it and Space, or tap a frond.
  Five withered and the round is over.
- **20 The Lamplighter.** Seven lamps; a lamp that goes out stays out. Three out and it's over.
- **21 The Last Planks.** A grid of hummocks; each crossing's fen comes from the day and the crossing,
  so everyone crosses the same fens. The haunting's footprints fall on the way across.
- **22 Top of the Stone.** Today's stones are the same for everyone. The handprint is always at the
  top, for whoever gets there.
- **23 What the Wind Uncovers.** A hundred seconds of wind; three snapped branches and it's over.
- **24 The Way Out.** The shape the smoke takes is a face, a bird or a hand.
- **25 Upstream.** Twelve ledges. The strength gauge shows the band each leap needs (it shifts with
  the flow), so you can always see why a leap fell short. Three knocks and the falls carry you down.
- **26 By Northlight.** Ninety seconds. Meeting the bear in the light leaves three berries behind.
  On nights the aurora is out over the woods, the curtains are brighter and wider.
- **27 Let Go.** Tonight's seeds show as shoots in the game's own meadow (not yet in the 3D meadow).
- **28 Whispers.** Four beeches, one on each arrow key; for a pair, press both within a third of a
  second. The notes are simple chimes made in code.
- **30 Foxfire.** The score is 1,000 less 60 for each touch past the fewest it can be done in, plus
  the seconds of glow left, so tonight's best here is the fewest touches. Every tangle needs at
  least three.
- **31 Call and Answer.** The howls are simple tones made in code until a CC0 howl is found.
  "Together" is the same howls for shades who start in the same minute; more ridges answering a
  group isn't built (it would need the game to know who else is there).
- **32 The Rubbing.** Every stone can be done: its runes lie along a way the rain can run from the cup
  to the foot of the stone, and every other square is turned at random. Something looks back through
  the hole on about half of visits, on one of the first three stones.
- **33 The Cache.** Every acorn can be reached and carried home: each tree is checked with the
  game's own jump physics before it's used. Days are the same trees for everyone today, so a dropped
  acorn lies on the same branch for the next shade. Its score is capped at 10,000.
- **36 The Wishing Well.** After Downwell, made our own. Today's well is the same for everyone, and
  every row of ledges leaves a way down. A round can add up to 400 wishes to the rim's tally.
- **37 Through the Gate.** The other moment is exactly six months and twelve hours on, and its
  season is the meteorological one (summer is June to August), so mid-June looks like summer. Seeing
  through the gate is a portal: the other world drawn from the matching place, clipped at the gate's
  plane. The bluff is the same for everyone today. Its score (for the journal only, not tonight's
  bests) is 100 for each kind ever brought back, plus the find's worth, so the journal's page always
  holds every kind.
- **38 The Moving Paths.** Today's clearings are the same for everyone. Ten points a piece walked (fifteen
  hurried), 25 for a crossing walked both ways, 50 plus ten a clearing for getting out.
- **39 Stillness.** In the woods, on the bench, facing away from the path. A tale heard goes in the
  journal only (not tonight's bests). The fireflies are drawn over the trees, so a trunk never hides a
  picture.
- **40 The Carillon.** The bells are one CC0 recording (a tubular bell at middle C, from VCSL), pitched
  for each bell. Tunes move mostly by step, begin on the chord and come home to it. Its score (for the
  journal) is 100 for each tune ever found.
- **41 Ribbon Toss.** First person (was a side view with a power meter). Five throws. The flick is
  read from the last tenth of a second of the drag. Whether it catches goes by what you see, not
  hidden depth: on the screen, near a bough, as it tops out or falls. Every throw tops out at the
  tree's own depth, so the arc's peak is where to aim. Only the old faded ribbons get in the way;
  tonight's ribbons from others are there to see. They show on the tree in the game (not yet on the
  3D wishing tree). Score is the height of each catch, out of 100.
- **42 Owl's Glide.** (Rebuilt: mice never came in reach. The dive took a second to fall and
  carried you a quarter screen past the mouse, and every flap hid the very mice a dive could reach.)
  Now the swoop finds the mouse in reach, and a flap only stirs the mice close by. Strength: five
  flaps at each snag (more if you've caught plenty), two back for each mouse, nine at most; a flap
  lifts about 32 px. Reach grows with height. Snags must be reached no lower than 18 px below their top.
  The air after a perch and the way in to the next are kept clear, and nothing stands in a clearing.
  Scoring: 50 a mouse, 100 a snag, 200 for first light. A careful autopilot reaches first light on
  about two nights in three; the tests hold it to at least half. The shadow that isn't yours
  scares no mice while it's there.
- **43 Be the Scarecrow.** (Rebuilt: spinning in circles caught every crow.) In the woods, through
  the scarecrow's eyes; ← → turn, Space shakes. A shake reaches 8 m, 24° either side of where you
  look; after one that finds something the straw settles in under half a second, after one at
  nothing in 1.3 s. Waves: 4 to 10 comers, walking 0.75 m/s at first and 12% faster each wave,
  from one side, then two, three, four. The still one waits while it's within your view; when only
  still ones are left and you're watching, the line says so. The ones close behind you get a line
  too ("close behind you, on your left"), for anyone without sound. Scoring: 10 a scattered one, 100 a
  wave held, 300 for the field. A player who faces each in time keeps the field (about three and a
  half minutes); one who spins and shakes holds three waves at most. The walk beside you comes most
  times you step out, after you're 10 m off.
- **45 Stepping Stones.** In the woods, on the real stones. Only on days the stream has a
  stepping-stone crossing (about one in three); the arcade lays some down when today has none.
  (Harder now: every hop used to be safe for the first quarter-minute, and you could stand and wait
  for the perfect moment.) A hop reaches 0.95 m up or down the stream; the stones swing 0.55 m from
  the first hop, 0.07 m wider and 5% faster each crossing, and each keeps its own swing, so they
  don't jump when the stream rises. Moss from the second crossing (2.5 s to hop off), sinking stones
  from the fourth, logs from the third. Balance: a lean grows on its own and the stone pushes it,
  harder the longer you stand; landing after a long hop jolts you. The round ends only in the stream:
  a careful hopper manages eight to fourteen crossings; mashing the hop lasts seconds. The stream
  carries you 22 m (less near its end) over seven seconds, then onto a bank, facing back upstream.
- **46 A Night in the Ring.** The ring's own time: four nights to a moon (full, waning, dark,
  waxing), twelve moons to a year, so the night you came in on comes round exactly once a year. You
  step in at midnight; a moon's look turns at noon of its last day, so its full-moon night is well
  inside it. Dark is three tenths of a day either side of midnight. A day lasts 0.8 s on the first
  night, down to 0.5 s on the fifth (the sky's change from day to dark stays under two a second, and
  muted). Scoring: 100 for the right night; otherwise 80 less 10 for each day off (nothing past
  eight). One press steps out, so pressing early loses the night; dance on a year and a half and the
  ring lets you go anyway. The status line names the moon you're under, and the one you came in on;
  the corner keeps its shape and colour.


## What they'd need

Most reuse what the first sixteen built (the cabinet, the kit, the journal, sound, tonight's best,
tallies and traces). New pieces:

- **A tension meter** for Still Water's fight, and a small table of fish (size, strength, hour,
  depth).
- **Darkness lit only for a moment**, for Echo: a cave drawn only where a call's echo reaches.
- **Notes in space** for Whispers: a soft tone per tree, and a pattern to repeat (the woods' sounds
  are natural recordings; these would be simple chimes).
- **Pairs of scenes** for Through the Gate, with differences drawn from the day's seed.
- **Path tiles** for The Moving Paths, and a puzzle grid for Foxfire, from the day's seed.
- **Three games in the 3D woods**: sitting on the bench (Stillness), looking through the scarecrow's
  eyes (Be the Scarecrow), and hopping the real stepping stones (Stepping Stones).
- **New traces**: tonight's biggest fish, milkweed shoots where seeds landed, forgotten acorns,
  ribbons on the wishing tree.
- **Sounds worth finding** (CC0): a wolf's howl for Howling Ridge, falling water for Hemlock Falls, a
  bell for the Bell Oak, crows for the Scarecrow.

## A first batch

1. **The Ember Vine** and **Still Water**: the two asked for, and two very different feels (a
   timing game in a group, and a slow, patient one alone).
2. **Echo**: a new way of seeing, and the best haunting of the lot.
3. **Through the Gate**: a quiet, eerie change of pace.
