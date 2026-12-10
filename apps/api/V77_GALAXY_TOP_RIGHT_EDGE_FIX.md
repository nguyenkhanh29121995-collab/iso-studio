# V77 — Galaxy top-right diagonal edge fix

Cause:
- V76 used ever-growing `gx/gy` offsets for the finite galaxy bitmap.
- After enough runtime, the transformed image edge entered the viewport and appeared as a diagonal orange/brown wedge in the top-right corner.

Fix:
- Remove cumulative translation from finite galaxy/planet-field layers.
- Use bounded multi-frequency (quasi-periodic) motion instead, so movement stays continuous without a visible reset.
- Increase galaxy overscan from 12% to 18% to keep transformed image edges safely outside the viewport.
- Keep repeating star textures on continuous accumulated background-position because they tile seamlessly.
- Preserve Luxury Banking + Sci-Fi Fintech styling and current motion speed.
