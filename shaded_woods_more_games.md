# Shaded Woods: Games for the Rest of the Woods (ideas)

Status: **all built** (17 to 45). The designs below are what each was built from; "As built" under 17 and 18, and the section "As built: 19 to 45" at the end, say where the games differ from them. Each place in the woods that has no game yet gets one here: fifteen clearings,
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
| 30 | Foxfire | Foxfire Clearing | night | cabinet | light every log in the fewest touches (a puzzle) |
| 31 | Call and Answer | Howling Ridge | night | cabinet | howl the shape of the answer |
| 32 | The Rubbing | The Standing Stone | any | cabinet | trace the worn runes with a steady hand |
| 33 | The Cache | The Hollow Oak | any | cabinet | a squirrel burying acorns, then finding them again |
| 34 | Keep the Candle | The Little Shrine | night | cabinet | shield the flame from gusts and moths |
| 35 | Under the Log | The Fallen Oak | any | cabinet | roll the log and catch what scatters |
| 36 | The Wishing Well | The Old Well | any | cabinet | toss acorns into the bucket far below |
| 37 | Through the Gate | The Gate to Nowhere | any | cabinet | spot what's different on the other side |
| 38 | The Moving Paths | The Blank Signpost | any | cabinet | lay a path for a walker before it runs out of ground |
| 39 | Stillness | A Quiet Bench | dusk | *woods* | sit still, and notice what comes out |
| 40 | The Bell Rope | The Bell Oak | any | cabinet | climb the rope by ringing on the beat |
| 41 | Ribbon Toss | The Wishing Tree | any | cabinet | throw a weighted ribbon up into the branches |
| 42 | Owl's Glide | The Owl's Pine | night | cabinet | glide silently, and drop on the mice |
| 43 | Be the Scarecrow | The Scarecrow | dusk | *woods* | turn to face the crows before they land |
| 44 | Seven Birches | The Birch Ring | any | cabinet | watch which birch the pale thing hides behind |
| 45 | Stepping Stones | the stream's stepping stones | any | *woods* | hop across before the current shifts the stones |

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

**Play.** New fronds come up among the roots as tight curls (fiddleheads) and unfurl, one after
another, then several at once. Touch each one at the moment it's fully open to shake its spores
loose in a little cloud of light. Touch too early and it curls back up; too late and it withers.
They come faster, in rings and runs that chase round the hollow.

**The haunting.** Once, a fiddlehead unfurls into a small pale hand, waves, and is a frond again.

**Keepsake.** A pressed frond for your best round, spotted with spores along its underside.

**Field note.** Ferns never flower. They spread by spores, from the undersides of their fronds.

### 20. The Lamplighter

*the trees stand in rows into the mist*

**Where and when.** Veilwood, at dusk or night.

**Play.** A row of lamps runs down the avenue on their posts, and the mist drifts in and dims them
one by one. Run up and down the row with your taper, relighting each lamp before it goes out. Every
lamp still lit scores, time after time; let three go dark and the avenue is lost. The mist comes
thicker, from both ends, and later it blows a gust that dims several lamps at once.

**The haunting.** At the far end of the avenue a lamp you never lit is burning. It goes out when you
reach it.

**Keepsake.** The longest you kept them all lit, drawn as a row of small flames.

**Field note.** Fog fills low ground first, because cold air sinks.

### 21. The Last Planks

*the needles turn gold, then let go*

**Where and when.** Tamarack Fen, any time.

**Play.** The boardwalk gives out, and the rest of the way is hummocks of sphagnum moss in black
water. Each one sinks slowly while you stand on it, and rises again once you've stepped off. Hop
hummock to hummock (a direction and a button) to the far tamarack, picking cranberries on the way.
Some hummocks are firm, some soft, and some only look like hummocks.

**The haunting.** Wet footprints appear on the hummocks just ahead of you, then fade.

**Keepsake.** Your fastest crossing, drawn as a line of steps over the water.

**Field note.** Sphagnum moss can hold many times its own weight in water.

### 22. Top of the Stone

*the ice carried it here, and never came back for it*

**Where and when.** The Carried Stone, any time.

**Play.** Climb the glacial erratic, hold to hold. Your hand reaches up and sways; let go when it's
over a hold to grab it. Your grip tires all the while, so don't dawdle. Lichen holds crumble if you
stay on them, and the stone is slicker after dark.

**The haunting.** At the top there's a handprint in the lichen, exactly the size of yours.

**Keepsake.** Your route up the stone.

**Field note.** The ice carried some boulders hundreds of miles from the rock they broke from.

### 23. What the Wind Uncovers

*the dunes buried these trees, and gave them back*

**Where and when.** Ghost Forest, any time.

**Play.** The wind sweeps ripples across the sand, and for a moment things show through: Petoskey
stones, old glass worn smooth, the silver roots of buried trees. Tap to dig each one before the sand
blows back over it. Dig where a buried branch is and it snaps. Gusts come in waves, faster as you
go.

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

**Play.** You're a brook trout at the foot of the falls. Leap up the cascade, ledge by ledge. Hold to
gather strength, and let go to leap; too weak and you fall back, too strong and you overshoot into
the rocks. The water pours faster the higher you go, and the ledges shift as the flow changes.

**The haunting.** A pale trout leaps beside you, always one ledge ahead.

**Keepsake.** The highest you climbed, marked on a sketch of the falls.

**Field note.** Brook trout need cold water, and the hemlocks' deep shade keeps a stream cool.

### 26. By Northlight

*the north shows its lights here, some nights*

**Where and when.** Northlight Heath, at night.

**Play.** The aurora's curtains sweep their light slowly across the heath, and only where it falls
can you see the berries. Pick the blue ones, not the red or green, before the light moves on. A
black bear is out picking too; it wanders the heath, and if you're near it when the light finds you
both, you have to back away and leave the berries there. On nights when the aurora is out in the
woods, the light comes in brighter, wider sweeps.

**The haunting.** A pail, half full, sits on a rock at the heath's edge. When you look back it's
gone.

**Keepsake.** Your fullest pail.

**Field note.** The northern lights are the sun's wind meeting the upper air, sixty miles up and
higher.

### 27. Let Go

*the milkweed is letting go of its seeds*

**Where and when.** Seedsilk Meadow, any time.

**Play.** You're one milkweed seed in a split pod. Let go when the wind's right, then ride it: lean
your silk left and right, catch the warm air rising off the meadow, and dodge the spider webs and
the crows. Come down softly on bare ground, as far from home as you can.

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

**Play.** You're a bat flying into the cave. It's dark, and you can only see by calling: tap, and
the echo outlines the cave walls and the moths for a moment, then fades. Call too often and the
moths hear you and scatter. Fly deeper, catching moths, without hitting the walls.

**The haunting.** Now and then, an echo comes back from something hanging in the dark. Call again
and there's nothing there.

**Keepsake.** The shape of the cave you mapped by echo.

**Field note.** A bat finds its way in the dark by listening to the echoes of its own calls.

### 30. Foxfire

*the fallen logs glow green in the dark*

**Where and when.** Foxfire Clearing, at night.

**Play.** A puzzle, for a change: the logs lie crossed and touching, some glowing, some dark. Touch a
log and it flips (glowing to dark, or dark to glowing), and so does every log touching it. Light
them all in as few touches as you can, before the glow fades from the clearing. Today's tangle of
logs comes from the day's seed, so everyone solves the same one.

**The haunting.** When you light the last log, the glow spells out a shape on the clearing floor for
a moment.

**Keepsake.** Today's tangle, and how few touches you took.

**Together.** Tonight's fewest touches here.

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

**Play.** The runes on the stone are almost worn away. Lay paper over them and trace each one with a
steady hand before the moonlight moves off it: stay on the line, and don't lift. Each stone has more
runes, and fainter.

**The haunting.** The last rune you trace is one you've never seen before.

**Keepsake.** Your rubbing.

**Field note.** Some lichens grow less than a millimetre a year, and live for centuries.

### 33. The Cache

*wide enough to sit inside, out of the wind*

**Where and when.** The Hollow Oak, any time.

**Play.** You're a squirrel. Acorns fall; carry each one off and bury it somewhere round the oak.
Then the light changes, a jay has been watching, and you have to dig them up again from memory before
it does. The more you remember, the more you keep.

**The haunting.** You dig up an acorn you never buried. It has a tiny face carved in it.

**Keepsake.** The acorns you found again.

**Together.** Acorns other shades forgot are still in the ground tonight, for anyone to find.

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

**Play.** Roll the log, and everything under it scatters: beetles, a centipede, a red eft, slugs, a
salamander. Catch each before it gets away into the leaves, gently: catch with the cupped hand
(a tap), not the grab (a hold), or you scare the rest. Then roll the log back. Each time, more come
out, faster.

**The haunting.** Under the log is a small carved figure. When you roll it again, it's gone.

**Keepsake.** A field-guide page of everything you've found.

**Field note.** A rotting log can be home to hundreds of kinds of living things.

### 36. The Wishing Well

*still holding water, and the moon in it*

**Where and when.** The Old Well, any time.

**Play.** The bucket hangs far down the well, swinging and bobbing on its rope. Toss acorns in an
arc down into it: aim, judge the throw, and let go. A coin from your pocket counts double, if you
can find one. The bucket swings wider as you go.

**The haunting.** Something tosses an acorn back up.

**Keepsake.** Your best throw, drawn as its arc down the well.

**Together.** Tonight's acorns, all in the bucket, as a tally on the well's rim.

**Field note.** A well has to reach below the water table, where the ground stays wet all year.

### 37. Through the Gate

*a stone arch, standing alone*

**Where and when.** The Gate to Nowhere, any time.

**Play.** Look through the arch and the woods on the other side are almost the same as on this side.
Almost. Spot each difference (a tree that leans the other way, a stone that's moved, a light that
shouldn't be lit) before dusk falls. The differences get smaller, and there are more of them.

**The haunting.** One difference is a figure standing on the other side, just where you're standing.
Look straight through again and it's gone.

**Keepsake.** The differences you found, sketched in pairs.

**Field note.** A stone arch needs no mortar: each stone leans on the next, and the keystone locks
them.

### 38. The Moving Paths

*its arms have weathered blank; the paths here move*

**Where and when.** The Blank Signpost, any time.

**Play.** A walker with a lantern sets off, slowly, and the ground ahead is bare. Lay path pieces in
front of it (straights, bends and crossings, drawn from a short pile) to lead it on round the
signpost. Every so often the paths here move: a piece you've laid turns by itself. Keep it walking.

**The haunting.** When your walker finally stops, the blank signpost shows a word for a moment: the
name of somewhere that isn't on any map.

**Keepsake.** The path you laid.

**Field note.** Many old roads began as deer trails, which follow the easiest ground.

### 39. Stillness

*weathered grey, facing nothing in particular*

**Where and when.** A Quiet Bench, at dusk. *In the woods.*

**Play.** Sit on the bench and the view stays where it is. Keep still; the less you move, the more
comes out of the woods in front of you: a deer at the edge of the trees, a fox, an owl on a branch,
a hare. Tap each as you notice it. Tap at nothing, or turn your head, and everything goes back into
hiding for a while.

**The haunting.** Someone sits down on the bench beside you. When you turn to look, there's no one.

**Keepsake.** Everything you saw, as a list in your journal.

**Field note.** Sit still in the woods for twenty minutes and the animals start going about their
business again.

### 40. The Bell Rope

*a bell hangs from a bough; no one rings it*

**Where and when.** The Bell Oak, any time.

**Play.** Climb the bell rope by ringing on the beat: each pull right on the beat takes you up a
hand's length, and a miss lets you slide. The beat quickens as you climb. Reach the bough, and ring
the bell from up there.

**The haunting.** After you stop, the bell rings once more.

**Keepsake.** How high you climbed.

**Field note.** Sound carries further on cool, still nights, when the air near the ground is colder
than the air above.

### 41. Ribbon Toss

*tied all over with faded ribbons*

**Where and when.** The Wishing Tree, any time.

**Play.** Throw a ribbon with a pebble tied in its end up into the branches. Catch a branch and it
wraps round and stays: the higher, the better the wish. The wind sways the branches and lifts the
old ribbons into the way.

**The haunting.** When you look up, one of the old ribbons is hanging against the wind.

**Keepsake.** Your ribbon's colour, and how high it reached.

**Together.** Ribbons tied tonight stay on the tree in the woods, for anyone passing.

**Field note.** Cloth that rots away is kindest to a wishing tree. A tight ribbon can strangle a
branch as it grows.

### 42. Owl's Glide

*something up there watches, and does not blink*

**Where and when.** The Owl's Pine, at night.

**Play.** You're the owl. Glide out from the pine, low over the bracken, between the trees. Gliding
loses height; flapping gains it back, but makes a sound the mice can hear. When a mouse shows, drop
on it. Glide as far as you can, quietly.

**The haunting.** When you land, there's an owl in the pine where you took off from, watching you.

**Keepsake.** The mice you caught, as marks along your flight.

**Field note.** An owl's soft-fringed feathers make its flight almost silent.

### 43. Be the Scarecrow

*still keeping a field the woods took back*

**Where and when.** The Scarecrow, at dusk. *In the woods.*

**Play.** Step inside the scarecrow and look out through its eyes, in the 3D woods. Crows come in
from all sides to land in the old field. Turn to face each before it lands (it's scared off by your
gaze). They come thicker, and from behind.

**The haunting.** As you walk away, look back: it has turned to watch you go.

**Keepsake.** The crows you kept off.

**Field note.** Crows can recognise a human face, and remember it for years.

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

**Play.** On the real crossing, in the 3D woods: the current pushes the stones about, rocking and
sliding. Hop from stone to stone, timing each hop to when the next one swings close, and pick up
whatever the stream has carried down. Get across and back as often as you can before the stones are
washed out of reach.

**The haunting.** A leaf boat floats past you, upstream.

**Keepsake.** Your best run across and back.

**Field note.** A stream moves its stones most in spring, when the snowmelt runs high.

---

## As built: 19 to 45

All in `frontend/src/woods/games/`, one file each (the file name is the game's id, mostly). They
follow their designs; where they differ, or where a choice had to be made:

- **19 Fiddleheads.** Eight spots round the hollow: ← → to move round it and Space, or tap a frond.
  Five withered and the round is over.
- **20 The Lamplighter.** Seven lamps; a lamp that goes out stays out. Three out and it's over.
- **21 The Last Planks.** A grid of hummocks; each crossing's fen comes from the day and the crossing,
  so everyone crosses the same fens. The haunting's footprints fall on the way across.
- **22 Top of the Stone.** Today's holds are the same for everyone. The handprint is always at the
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
- **32 The Rubbing.** On about half the stones, the last rune is the one you've never seen before.
- **33 The Cache.** The acorns you never dig up again (and the jay doesn't take) are left as tonight's
  forgotten acorns for the next shade to find.
- **36 The Wishing Well.** Looking straight down the shaft. Ten throws; every fourth is a coin.
- **37 Through the Gate.** Wrong guesses cost three seconds of daylight.
- **38 The Moving Paths.** The walker sets off after seven seconds.
- **39 Stillness.** In the woods, on the bench, facing away from the path. Seventy-five seconds of
  dusk. The one sitting beside you is at the edge of your sight; turn your head and they're gone.
- **40 The Bell Rope.** The bell is a chime made in code until a CC0 bell is found.
- **41 Ribbon Toss.** Five throws. Tonight's ribbons show on the tree in the game (not yet on the 3D
  wishing tree).
- **42 Owl's Glide.** The haunting: when you land, the view drifts back to the pine you took off
  from, and there's an owl in it.
- **43 Be the Scarecrow.** In the woods, through the scarecrow's eyes; ← → turn. Crows behind you
  are heard (their wings, panned left or right). After you step out, two faint lights in its face
  follow you as you walk away.
- **45 Stepping Stones.** In the woods, on the real stones, which rock and slide with the current and
  swing wider as time goes on. Only on days the stream has a stepping-stone crossing (about one in
  three); the arcade lays some down when today has none.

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
