/**
 * Every game in the woods, in the order of the minigame doc: where it's found, when, and whether
 * it plays in the inset screen (a cabinet) or out in the 3D woods. The woods, the journal and the
 * arcade all read this list.
 *
 * cap: the highest score the server believes (mirrored in backend games_service.CLIENT_SCORED).
 * finishes: a round always comes to an end (a timer, or lives), so the smoke test can insist on it.
 */
import { BRAMBLE_RUN } from './bramble.js'
import { CAIRN } from './cairn.js'
import { HOLD_BACK_THE_DARK } from './darkness.js'
import { EMBER_VINE } from './embervine.js'
import { STILL_WATER } from './fishing.js'
import { FIDDLEHEADS } from './fiddleheads.js'
import { LAMPLIGHTER } from './lamplighter.js'
import { LAST_PLANKS } from './lastplanks.js'
import { TOP_OF_THE_STONE } from './topofstone.js'
import { WIND_UNCOVERS } from './windsand.js'
import { THE_WAY_OUT } from './wayout.js'
import { UPSTREAM } from './upstream.js'
import { BY_NORTHLIGHT } from './northlight.js'
import { LET_GO } from './letgo.js'
import { WHISPERS } from './whispers.js'
import { ECHO } from './echo.js'
import { FOXFIRE } from './foxfire.js'
import { CALL_AND_ANSWER } from './howl.js'
import { THE_RUBBING } from './rubbing.js'
import { THE_CACHE } from './cache.js'
import { KEEP_THE_CANDLE } from './candle.js'
import { UNDER_THE_LOG } from './underlog.js'
import { WISHING_WELL } from './wishingwell.js'
import { THROUGH_THE_GATE } from './gate.js'
import { THE_MOVING_PATHS } from './paths.js'
import { THE_BELL_ROPE } from './bellrope.js'
import { RIBBON_TOSS } from './ribbons.js'
import { OWLS_GLIDE } from './owlglide.js'
import { SEVEN_BIRCHES } from './birches.js'
import { A_NIGHT_IN_THE_RING } from './ringnight.js'
import { STILLNESS } from './stillness.js'
import { BE_THE_SCARECROW } from './scarecrow.js'
import { STEPPING_STONES } from './steppingstones.js'
import { LEAF_BOATS } from './leafboats.js'
import { FIREFLY_JAR } from './fireflies.js'
import { GOLDEN_FALL } from './goldenfall.js'
import { MOTH } from './moth.js'
import { TOADSTOOL_HOP } from './toadstool.js'
import { NIGHT_ROWING } from './rowing.js'
import { RUNEBREAK } from './runebreak.js'
import { STARS } from './stars.js'
import { STATUES } from './statues.js'
import { TWO_LIGHTS } from './twolights.js'
import { WISP_LINE } from './wisps.js'
import { WOODPILE } from './woodpile.js'
import { SKIPPING } from './skipping.js'

export const GAMES = [
  { n: 1, game: STARS, cap: 20000, mode: 'woods', where: 'Moonrise Knoll', when: 'once it is dark enough for stars', together: 'the lines everyone drew tonight glow faintly in everyone’s sky' },
  { n: 3, game: LEAF_BOATS, cap: 5000, mode: 'woods', where: 'Any footbridge over the stream', when: 'any time', together: 'ghost leaves: other runs from that bridge, at least an hour old' },
  { n: 2, game: { ...SKIPPING, id: 'skipping', title: 'Skipping Stones' }, cap: 200, mode: 'woods', where: 'Any sandy or shingle beach, facing the lake', when: 'any time' },
  { n: 4, game: WISP_LINE, cap: 50000, finishes: true, mode: 'cabinet', where: 'Twilight Grove', when: 'any time', together: 'everyone in the grove gathers from the same mist' },
  { n: 5, game: MOTH, cap: 20000, finishes: true, mode: 'cabinet', where: 'The Left Lantern (on days it is in the woods)', when: 'after dusk' },
  { n: 8, game: GOLDEN_FALL, cap: 3000, finishes: true, mode: 'cabinet', where: 'Elder Boughhall', when: 'any time', together: "today's ten levels fall the same for everyone; tonight's catch lights the elder's lanterns" },
  { n: 9, game: HOLD_BACK_THE_DARK, cap: 3000, finishes: true, mode: 'cabinet', where: 'Deep Shade', when: 'at night', together: 'the same waves for everyone there; more shades, more sides' },
  { n: 10, game: NIGHT_ROWING, cap: 10000, finishes: true, mode: 'cabinet', where: 'Your boat, wherever you came ashore', when: 'any time; best at night', together: 'bring back a lantern and it floats near your landing tonight' },
  { n: 11, game: CAIRN, cap: 5000, finishes: true, mode: 'cabinet', where: 'The boulder shores, and the top of Moonrise Knoll', when: 'any time', together: 'your tallest cairn of the day stays standing there for anyone to find' },
  { n: 12, game: TOADSTOOL_HOP, cap: 100, finishes: true, mode: 'cabinet', where: 'Dimwater Reach', when: 'at night', together: 'played together: everyone in the Reach hops the same rounds' },
  { n: 13, game: TWO_LIGHTS, cap: 20000, finishes: true, mode: 'cabinet', where: 'The Mirror Pool (on days it is in the woods)', when: 'still nights' },
  { n: 14, game: WOODPILE, cap: 100000, finishes: true, mode: 'cabinet', where: 'The Lone Chimney (on days it is in the woods)', when: 'dusk or night', together: "today's logs come in the same order for everyone" },
  { n: 15, game: STATUES, cap: 2000, finishes: true, mode: 'cabinet', where: 'The Nameless Stones (on days they are in the woods)', when: 'any time' },
  { n: 16, game: FIREFLY_JAR, cap: 2000, finishes: true, mode: 'cabinet', where: 'Mossy Clearing', when: 'at night', together: "tonight's codes are the same for everyone; tonight's jars warm the pool's light" },
  { n: 6, game: BRAMBLE_RUN, cap: 30000, finishes: true, mode: 'cabinet', where: 'Bramble Edge', when: 'any time', together: "today's four thickets are the same for everyone" },
  { n: 7, game: RUNEBREAK, mode: 'cabinet', where: 'The Stone Circle', when: 'any time', together: 'played together: the rim is shared out in arcs' },
  { n: 17, game: EMBER_VINE, cap: 2000, finishes: true, mode: 'cabinet', where: 'The Old Burn (on days it is in the woods)', when: 'any time; best at night', together: 'everyone who starts in the same round jumps the same vine' },
  { n: 18, game: STILL_WATER, cap: 600, finishes: true, mode: 'cabinet', where: 'The Drowned Wood (on days it is in the woods)', when: 'any time; best at dusk and night', together: "tonight's biggest fish here" },
  { n: 19, game: FIDDLEHEADS, cap: 30000, finishes: true, mode: 'cabinet', where: 'Fern Hollow', when: 'any time' },
  { n: 20, game: LAMPLIGHTER, cap: 30000, finishes: true, mode: 'cabinet', where: 'Veilwood', when: 'at dusk or night' },
  { n: 21, game: LAST_PLANKS, cap: 20000, finishes: true, mode: 'cabinet', where: 'Tamarack Fen (on days it is in the woods)', when: 'any time', together: "each crossing is the same fen for everyone today" },
  { n: 22, game: TOP_OF_THE_STONE, cap: 10000, finishes: true, mode: 'cabinet', where: 'The Carried Stone (on days it is in the woods)', when: 'any time; slicker after dark', together: "today's stones are the same for everyone" },
  { n: 23, game: WIND_UNCOVERS, cap: 10000, finishes: true, mode: 'cabinet', where: 'Ghost Forest (on days it is in the woods)', when: 'any time' },
  { n: 24, game: THE_WAY_OUT, cap: 2400, finishes: true, mode: 'cabinet', where: 'Cedar Tangle (on days it is in the woods)', when: 'any time' },
  { n: 25, game: UPSTREAM, cap: 20000, finishes: true, mode: 'cabinet', where: 'Hemlock Falls (on days it is in the woods)', when: 'any time', together: "today's falls are the same for everyone" },
  { n: 26, game: BY_NORTHLIGHT, cap: 20000, finishes: true, mode: 'cabinet', where: 'Northlight Heath (on days it is in the woods)', when: 'at night', together: 'the lights come more easily on nights the aurora is out over the woods' },
  { n: 27, game: LET_GO, cap: 20000, finishes: true, mode: 'cabinet', where: 'Seedsilk Meadow (on days it is in the woods)', when: 'any time', together: "milkweed shoots where tonight's seeds came down" },
  { n: 28, game: WHISPERS, cap: 200, finishes: true, mode: 'cabinet', where: 'Whispering Beeches (on days it is in the woods)', when: 'any time' },
  { n: 29, game: ECHO, cap: 10000, finishes: true, mode: 'cabinet', where: 'Coldbreath Sink (on days it is in the woods)', when: 'at dusk or night' },
  { n: 30, game: FOXFIRE, cap: 900, finishes: true, mode: 'cabinet', where: 'Foxfire Clearing (on days it is in the woods)', when: 'at night', together: 'played together: everyone in the clearing grows through the same log' },
  { n: 31, game: CALL_AND_ANSWER, cap: 500, finishes: true, mode: 'cabinet', where: 'Howling Ridge (on days it is in the woods)', when: 'at night', together: 'shades who start in the same minute hear the same howls' },
  { n: 32, game: THE_RUBBING, cap: 10000, finishes: true, mode: 'cabinet', where: 'The Standing Stone (on days it is in the woods)', when: 'any time', together: "today's stones are the same for everyone" },
  { n: 33, game: THE_CACHE, cap: 10000, finishes: true, mode: 'cabinet', where: 'The Hollow Oak (on days it is in the woods)', when: 'any time', together: "an acorn another shade dropped today is still where it fell on the branches" },
  { n: 34, game: KEEP_THE_CANDLE, cap: 50000, finishes: true, mode: 'cabinet', where: 'The Little Shrine (on days it is in the woods)', when: 'at night' },
  { n: 35, game: UNDER_THE_LOG, cap: 10000, finishes: true, mode: 'cabinet', where: 'The Fallen Oak (on days it is in the woods)', when: 'any time' },
  { n: 36, game: WISHING_WELL, cap: 10000, finishes: true, mode: 'cabinet', where: 'The Old Well (on days it is in the woods)', when: 'any time', together: "tonight's wishes, the coins every shade brought back up, as a tally on the rim" },
  { n: 37, game: THROUGH_THE_GATE, cap: 10000, mode: 'woods', where: 'The Gate to Nowhere (on days it is in the woods)', when: 'any time', together: 'alone over there: no one else is' },
  { n: 38, game: THE_MOVING_PATHS, cap: 10000, finishes: true, mode: 'cabinet', where: 'The Blank Signpost (on days it is in the woods)', when: 'any time' },
  { n: 40, game: THE_BELL_ROPE, cap: 10000, mode: 'cabinet', where: 'The Bell Oak (on days it is in the woods)', when: 'any time', together: "tonight's tune in the stars is the same for everyone" },
  { n: 41, game: RIBBON_TOSS, cap: 600, finishes: true, mode: 'cabinet', where: 'The Wishing Tree (on days it is in the woods)', when: 'any time', together: 'ribbons tied tonight stay on the tree' },
  { n: 42, game: OWLS_GLIDE, cap: 5000, finishes: true, mode: 'cabinet', where: "The Owl's Pine (on days it is in the woods)", when: 'at night', together: 'tonight’s six stretches are the same for everyone' },
  { n: 44, game: SEVEN_BIRCHES, cap: 200, finishes: true, mode: 'cabinet', where: 'The Birch Ring (on days it is in the woods)', when: 'any time' },
  { n: 39, game: STILLNESS, cap: 3000, mode: 'woods', where: 'A Quiet Bench (on days it is in the woods)', when: 'at dusk or night' },
  { n: 43, game: BE_THE_SCARECROW, cap: 10000, mode: 'woods', where: 'The Scarecrow (on days it is in the woods)', when: 'at dusk or night', together: 'tonight’s seven waves are the same for everyone' },
  { n: 46, game: A_NIGHT_IN_THE_RING, cap: 500, finishes: true, mode: 'cabinet', where: 'The Mushroom Ring (on days it is in the woods)', when: 'at night', together: 'tonight’s five nights are the same for everyone' },
  { n: 45, game: STEPPING_STONES, cap: 2000, mode: 'woods', where: "The stream's stepping stones (on days the stream has them)", when: 'any time' },
].sort((a, b) => a.n - b.n)

export const gameById = (id) => GAMES.find((entry) => entry.game.id === id)

/** For the journal: every game, with where to find it. */
export const JOURNAL_GAMES = GAMES.map(({ game, where, when }) => ({ ...game, where: `${where}, ${when}.` }))
