# Sounds

Every recording here is **CC0** (public domain dedication), from OpenGameArt and (the bell) the
Versilian Community Sample Library. No credit is required, but the authors are named below anyway. `src/woods/games/sound.js` maps each file to the sounds the
games play, and sets each file's default speed and volume. One recording can serve more than once:
the fire, sped up and quiet, is also the lantern's small flame.

Two very simple sounds are made in code instead: the chimes, and an ember's hiss.

| File | Used for | From | Author | Changes |
|---|---|---|---|---|
| `night-crickets.mp3` | Night ambience (Moth to the Lantern) | [Crickets Ambient Noise – loopable](https://opengameart.org/content/crickets-ambient-noise-loopable) (`crickets.mp3`) | Wolfgang_ | None |
| `fire-crackle.ogg` | Campfire, lantern flame, flare | [Fire Crackling](https://opengameart.org/content/fire-crackling) (`fire-1.ogg`) | AntumDeluge | None |
| `wings-flap.ogg` | Moth wings, played sped up | [Large Wings Flap](https://opengameart.org/content/large-wings-flap) (`wings_flap_large.ogg`) | AntumDeluge, based on a sound by dave.des | None |
| `leaf-rustle.flac` | A leaf brushing past | [20 Rustles of dry leaves](https://opengameart.org/content/20-rustles-dry-leaves) (`rustle10.flac`) | qubodup | One of the twenty |
| `throw-swish.wav` | A stone leaving the hand | [Swishes Sound Pack](https://opengameart.org/content/swishes-sound-pack) (`swish-4.wav`) | artisticdude | One of the thirteen |
| `water-skip.flac` | A stone skipping | [6 Short water splashes](https://opengameart.org/content/6-short-water-splashes) (`water_splash-05.flac`) | ezwa (pdsounds.org), cut by qubodup | One of the six |
| `water-plop.flac` | A stone going under, played slowed | the same (`water_splash-04.flac`) | ezwa, cut by qubodup | One of the six |
| `lake-lapping.mp3` | Waves on the shore (Skipping Stones) | [Sea and river wave sounds](https://opengameart.org/content/sea-and-river-wave-sounds) (`VistulaShort.mp3`) | RandomMind | 30 seconds cut from 1:00, by whole MP3 frames (no re-encoding) |
| `stone-strike.ogg` | A spark striking a stone (Runebreak) | [Impact](https://opengameart.org/content/impact) (`qubodupImpactStone.ogg`) | qubodup | None |
| `wood-knock.ogg` | A lantern catching the spark (Runebreak) | the same (`qubodupImpactWood.ogg`) | qubodup | None |
| `bell-strike.wav` | The carillon's bells, pitched for each (The Carillon) | [VCSL](https://github.com/sgossner/VCSL), Idiophones/Struck Idiophones/Tubular Bells 1 (`chimes_C4_ff_rr2.wav`) | Versilian Studios | The first 5 seconds (of 18), faded out over the last 1.4; mixed to mono and resampled to 32 kHz, 16-bit; normalised to -1 dBFS |

To swap a sound, drop in a new file and point its entry in `SOUND_FILES` at it. The games stay
silent for any file that's missing.
