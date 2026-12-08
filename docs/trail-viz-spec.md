# Trail viz: Mount Sneffels (master spec v1)

Committee review 2026-12-07: 3 blind reviewers (data and legal, engineering, design fit). Rulings are applied below. Mockup: `trail/index.html`.

## Goal
A small 3D terrain block of Mount Sneffels (San Juans, Colorado) for brandonjeppson.com. White contour lines on a dark block. The standard summit route draws itself in red once, then holds.

Why it is on the site: it backs the colophon line about starting from the data. It is built from real public data (an OSM trail over USGS terrain), not a stock graphic. If it reads as decoration, cut it.

## Invariant
Every number on screen traces to a named public source, and the attribution is visible.

## Decisions already made
- **Data source.** Public data only. AllTrails is not used: its terms bar scraping (§4.1(vii)) and copying its products (§2.5).
- **Trail.** OpenStreetMap (ODbL).
  - Ways: Blue Lakes Trail 247939573, then 361348817 up to the junction (node 2547810537), then "Mount Sneffels Trail" 361348822 to the summit.
  - 66 points, 1.56 km, starting at about 3,797 m.
  - The last node is 3.9 m from the peak node. Continuity checked.
- **Route name.** "South Slopes", the standard route (14ers.com snef1). It is not the Southwest Ridge.
- **Height on the caption.** 14,155 ft, from 14ers.com, used everywhere. The DEM summit is 4,308 m (14,134 ft). The live counter reads the DEM, so it tops out near 14,125 ft. That gap is accepted: the counter shows the ground under the trail, and the caption shows the named peak.
- **Terrain.** AWS Terrain Tiles, terrarium, zoom 14, 7.53 m per pixel.
  - Crop 229 x 272 px. The build step is offline and runs once.
  - Encoding: uint16 little-endian, value = (elev - 3597.3) x 10, giving 0.1 m steps (16 bits needed: 8-bit steps cause stair-stepped contours).
  - `trail/sneffels.bin` is 124,576 bytes raw. Metadata is in `trail/sneffels.json`.
- **Attribution.** Both lines are required, linked, on the page:
  - "Trail © OpenStreetMap contributors, ODbL", linking to openstreetmap.org/copyright.
  - "3DEP terrain courtesy of the U.S. Geological Survey, via AWS Terrain Tiles."
- **Renderer.** Live WebGL with three.js. No GIF: it is blurry and gets no sharper. Budget measured by the reviewer:
  - three r170 is 171 KB gzipped.
  - The grid is about 44 KB gzipped.
  - Poster about 60 KB.
  - Total about 275 KB, under the 1 MB cap.
- **Contours.**
  - One shader for the top and the four side walls, with a line every 40 m of world height.
  - Width uses `fwidth`, clamped with `max(fwidth(t), .002)` so lines do not blow up on flat ground.
  - Colour (owner, 2026-12-07): elevation ramp from pale #EEF2F6 at the valley floor to navy #002E5D at the summit, on a transparent stage for a white page. Lines are a darker shade of the ramp, lighter on the navy top.
- **Trail.**
  - Red #E4002B, the only new colour. Never use it for text.
  - Mockup: route resampled every 2 m, draped 3 m above the ground, drawn as a tube grown with `setDrawRange`.
  - Final build: draw the trail inside the terrain shader from a baked distance-to-route plus arclength texture, with `arclen < t`. This removes clipping into convex ground.
- **Motion.**
  - Draw once over 6 s, eased, when the block scrolls into view. Then hold the full route.
  - No draw loop. A click replays the draw.
  - Owner, 2026-12-07: the block turns slowly counterclockwise (seen from above), one turn per 90 s. This overrides the committee's no-orbit ruling.
  - Reduced motion: render the final frame once and stop.
- **Camera.** Fixed three-quarter view from the south-east; the block turns under it. No user controls.
- **Placement.**
  - One block in the colophon (`.colo`), columns 1 to 9 under the thesis.
  - Not a ledger spread: that would break the fixed "8" and "/ VIII" counts. Not the hero: it is already full.
  - Max 560 px wide, 4:3.
- **Caption.** One line in IBM Plex Mono: "Mount Sneffels · 14,155 ft · South Slopes", with the live elevation at the right. The attribution goes in small print below it.

## Build checklist (from the mockup to the site)
1. Self-host the pinned three.js file. No CDN, so there is no SRI or uptime risk.
2. Give the data files a hashed name. Pages caches for 10 minutes.
3. Add a poster `<img>` of the final frame, with width and height set, so nothing shifts. It is the no-WebGL fallback.
4. Handle `webglcontextlost` and `visibilitychange`. Cap devicePixelRatio at 2 (done in the mockup).
5. Lazy-load the module on IntersectionObserver.
6. Replace the tube with the shader trail.
7. Insert the block into `.colo` in `index.html`.

## Considered and rejected
- AllTrails data and maps: barred by its terms.
- GIF or MP4: blurry, no crispness, and similar weight.
- A looping draw: noise on a hiring page.
- The dark #0E1C2C block: elevation was hard to read, and the page is light.
- A 9th ledger spread, or the hero: both break the existing layout.
- "Southwest Ridge" caption: the wrong route.

## Done means
- Summit within 10 m of OSM (DEM 4,308 m vs OSM 4,315 m: pass). Route end within 15 m of the peak node (3.9 m: pass).
- Under 1 MB added. Attribution visible. Reduced motion honoured.
- 60 fps on a 2020 MacBook Air, and works in iPhone Safari. Both are unverified until tested on the real devices.

## Gallery (owner, 2026-12-07)
The single block became a slideshow of 6 climbs in `trail/index.html`: Sneffels (South Slopes), Shasta (Hotlum-Bolam), Timpanogos (Timpooneke), Maroon Bells (Maroon Lake to Crater Lake), Nebo (North Peak trail), Pfeifferhorn (Red Pine). Buttons, dots and arrow keys switch peaks; each peak is scaled and framed to fit; contour spacing adapts to relief.
- Data per peak: `trail/<slug>.bin` + `<slug>.json`, built offline from OSM and AWS Terrain Tiles (scripts in the session scratchpad, not in the repo).
- Shasta's upper 4 km is approximate: a ridge-favouring least-cost path on the DEM, flagged on the page, because OSM only has a hand-drawn line above treeline.
- Peak heights from Wikipedia except Sneffels (14ers.com). Pfeifferhorn's route was assumed (standard Red Pine route).

## Satellite look (owner, 2026-12-08)
A second look drapes real imagery over the same terrain. Toggle "Satellite / Map" on `trail/index.html`, or `?look=sat`, or `data-look="sat"` on `.peaks`. The homepage opens on the satellite look (owner, 2026-12-08); its button switches to the map.
- Imagery per peak, `trail/<slug>.sat.jpg`, 1024 px on the long side, cropped to the exact Web Mercator bounds of that peak's terrain grid.
- Sneffels, Shasta, Imogene: USDA NAIP via the USGS National Map ImageServer (public domain, summer, sharp).
- Timpanogos, Nebo, Pfeifferhorn: Sentinel-2 cloudless 2016 by EOX (CC BY 4.0), 10 m. The NAIP Utah capture in the USGS service is snow-covered, so it was rejected. EOX 2018 and later years look better but are CC BY-NC-SA 4.0.
- Imagery is loaded only when the satellite look is on. Walls are a flat earth tone; contour lines are off.
- Fetch scripts (`naip.py`, `s2.py`, bounds capture `sat.py`) are in the session scratchpad, not the repo.

## Sundance (owner, 2026-12-08)
A 7th slide: Sundance Mountain Resort, front and back mountain, with the owner's two favourite runs in red.
- Bishop's Bowl to Pipeline (1.33 km): Bishop's Bowl, a short Shauna's link, Pipeline.
- Amy's Ridge to Wildwood (2.49 km, owner-confirmed line): Amy's Ridge, Badlands to Red's lift base, Long Hollow to Flathead lift base, then on to the Wildwood lift base. In OSM, Badlands branches off Grizzly Ridge, so the line uses 228 m of Grizzly Ridge to reach it. The last 485 m (two unnamed runs) and the short Shauna's link on Bishop's are from the OSM piste graph.
- Every other OSM downhill run is a faint white line; the 7 chairlifts are dark straight lines. Caption shows total length instead of live elevation.
- `sundance.json` adds `routes`, `routeNames`, `runs`, `lifts` and `km` as a list. Imagery: NAIP (fall capture, cut runs visible).
