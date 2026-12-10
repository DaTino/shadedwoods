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
import { LEAF_BOATS } from './leafboats.js'
import { FIREFLY_JAR } from './fireflies.js'
import { GOLDEN_FALL } from './goldenfall.js'
import { MOTH } from './moth.js'
import { RING_DANCE } from './ringdance.js'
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
  { n: 2, game: { ...SKIPPING, id: 'skipping', title: 'Skipping Stones' }, cap: 200, mode: 'woods', where: 'Any sandy or shingle beach, facing the lake, or Dimwater Reach', when: 'any time' },
  { n: 4, game: WISP_LINE, cap: 50000, finishes: true, mode: 'cabinet', where: 'Twilight Grove', when: 'any time', together: 'everyone in the grove gathers from the same mist' },
  { n: 5, game: MOTH, cap: 20000, finishes: true, mode: 'cabinet', where: 'The Left Lantern (on days it is in the woods)', when: 'after dusk' },
  { n: 8, game: GOLDEN_FALL, cap: 3000, finishes: true, mode: 'cabinet', where: 'Elder Boughhall', when: 'any time', together: "one fall for everyone there; tonight's catch lights the elder's lanterns" },
  { n: 9, game: HOLD_BACK_THE_DARK, cap: 3000, finishes: true, mode: 'cabinet', where: 'Deep Shade', when: 'at night', together: 'the same waves for everyone there; more shades, more sides' },
  { n: 10, game: NIGHT_ROWING, cap: 10000, finishes: true, mode: 'cabinet', where: 'Your boat, wherever you came ashore', when: 'any time; best at night', together: 'bring back a lantern and it floats near your landing tonight' },
  { n: 11, game: CAIRN, cap: 5000, finishes: true, mode: 'cabinet', where: 'The boulder shores, and the top of Moonrise Knoll', when: 'any time', together: 'your tallest cairn of the day stays standing there for anyone to find' },
  { n: 12, game: RING_DANCE, cap: 50000, finishes: true, mode: 'cabinet', where: 'The Mushroom Ring (on days it is in the woods)', when: 'at night', together: "today's tune is the same for everyone" },
  { n: 13, game: TWO_LIGHTS, cap: 20000, finishes: true, mode: 'cabinet', where: 'The Mirror Pool (on days it is in the woods)', when: 'still nights' },
  { n: 14, game: WOODPILE, cap: 100000, finishes: true, mode: 'cabinet', where: 'The Lone Chimney (on days it is in the woods)', when: 'dusk or night', together: "today's logs come in the same order for everyone" },
  { n: 15, game: STATUES, cap: 2000, finishes: true, mode: 'cabinet', where: 'The Nameless Stones (on days they are in the woods)', when: 'any time' },
  { n: 16, game: FIREFLY_JAR, cap: 2000, finishes: true, mode: 'cabinet', where: 'Mossy Clearing', when: 'at night', together: "one swarm for everyone there; tonight's jars warm the pool's light" },
  { n: 6, game: BRAMBLE_RUN, cap: 30000, finishes: true, mode: 'cabinet', where: 'Bramble Edge', when: 'any time', together: "today's maze is the same for everyone" },
  { n: 7, game: RUNEBREAK, mode: 'cabinet', where: 'The Stone Circle', when: 'any time', together: 'played together: the rim is shared out in arcs' },
].sort((a, b) => a.n - b.n)

export const gameById = (id) => GAMES.find((entry) => entry.game.id === id)

/** For the journal: every game, with where to find it. */
export const JOURNAL_GAMES = GAMES.map(({ game, where, when }) => ({ ...game, where: `${where}, ${when}.` }))
