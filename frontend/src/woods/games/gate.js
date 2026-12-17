/**
 * Through the Gate (The Gate to Nowhere). From one side the arch is only an arch. From its back, the
 * opening shows somewhere else: the Far Bluff, a sandstone promontory over a river valley, half a
 * year and half a day away, under that moment's real sky. Walk through, and you're there. Walk back
 * through its gate, or step off the edge (you fall, into mist, and you're standing in front of the
 * gate). Each visit there's one thing of that season to find; carried back, it changes as it crosses.
 *
 * Played out in the woods (gateway.js, beyond*.js): this is its page in the journal.
 *
 * The haunting: now and then, looking back through the gate from the bluff, a shade stands on the
 * woods side, just where you stood, looking in. Look again, and nothing.
 */
import { FINDS } from '../beyond.js'

export const THROUGH_THE_GATE = {
  id: 'gate',
  title: 'Through the Gate',
  size: [160, 120],
  help: 'Look through the arch from its back · walk through · one thing to find, each visit · walk back through, or step off the edge',
  fieldNote: 'Sandstone bluffs like these were laid down as sand on the floor of a shallow sea, some 450 million years ago.',

  /** The keepsake: a page of the kinds you've brought back through the gate, each changed. */
  drawKeepsake(g, { kinds = [] }, w, h) {
    g.fillStyle = '#ece4ce'
    g.fillRect(2, 2, w - 4, h - 4)
    const all = Object.keys(FINDS)
    all.forEach((kind, i) => {
      const x = 6 + (i % 8) * 8
      const y = 8 + Math.floor(i / 8) * 18
      const have = kinds.includes(kind)
      g.fillStyle = have ? FINDS[kind].color : 'rgba(58,36,20,0.18)'
      g.fillRect(x, y, 5, 5)
      if (have) {
        // pressed into the page: a shadow beneath it
        g.fillStyle = 'rgba(58,36,20,0.35)'
        g.fillRect(x + 1, y + 5, 5, 1)
      }
    })
  },
}
