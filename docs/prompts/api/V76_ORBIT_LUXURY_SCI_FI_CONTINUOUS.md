# V76 — Orbit luxury + sci-fi continuous background

- Merges both requested directions:
  - Banking luxury: richer gold / amber / premium orange glow
  - Sci-fi fintech: stronger data rings, radar sweep, digital grid, dashboard feel
- Keeps the solar system and multiple planets.
- The background no longer relies on looping CSS keyframes for the main sky motion.
- A JS time integrator now drives galaxy drift, starfield drift, orbits, planet bobbing and radar/data motion continuously.
- Result: the background keeps moving and does not visibly reset at the end of a short loop.
- Motion still pauses while dragging/scrolling/modal-open to protect interaction smoothness.
