# Sky data

`stars.json` and `milkyway.json` are compact extracts of the data shipped with
[d3-celestial](https://github.com/ofrohn/d3-celestial) 0.7.35 (© 2015 Olaf Frohn, BSD-3-Clause),
regenerated with `node scripts/build_sky_data.mjs <d3-celestial>/data`.

- **Stars** (to magnitude 6, J2000): XHIP, an extended Hipparcos compilation (Anderson & Francis 2012,
  VizieR V/137D).
- **Milky Way outline**: Milky Way Outline Catalog, Jose R. Vieira (skymap.com).

Sun, Moon and planet positions are computed at runtime with
[astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT).
