# BrainBox Reviews shorts

Sketches for vertical videos (1080x1920). Everything is built from review cards, with the 3D scene of the website.
Plan, scripts and rules: Knowledge OS note "BrainBox Reviews - Shorts plan".

- `scene.js`: copy of `landing/scene.js` with `word()` (any word or number built from cards), `window.PLACE`, `window.SEQ` (order of shapes), `window.LITV` (how many of the five stars are gold) and `window.__shot(state)` (draw one exact frame).
- `1.html` to `6.html`: opening pictures. `clip.html`: motion test, `window.FRAME(seconds)`.
- Run: `ln -s ../landing/shots shots`, put the fonts Bricolage Grotesque and Instrument Sans in `fonts/` (npm `@fontsource-variable/...`), `python3 -m http.server 4841`, then `python3 shoot.py` or `python3 clip.py` and join `c/*.jpg` with ffmpeg at 30 fps.
- Speed: 6.4 seconds at 720x1280 took 24 to 28 seconds on two processor cores without a graphics card.

This branch isn't merged into `main`: the website deploys from there.
