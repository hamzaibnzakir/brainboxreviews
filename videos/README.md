# BrainBox Reviews shorts

Sketches for vertical videos (1080x1920). Everything is built from review cards, with the 3D scene of the website.
Plan, scripts and rules: Knowledge OS note "BrainBox Reviews - Shorts plan".

- `scene.js`: copy of `landing/scene.js` with `word()` (any word or number built from cards), `window.PLACE`, `window.SEQ` (order of shapes), `window.LITV` (how many of the five stars are gold) and `window.__shot(state)` (draw one exact frame).
- `1.html` to `6.html`: opening pictures. `clip.html`: motion test, `window.FRAME(seconds)`.
- Run: `ln -s ../landing/shots shots`, put the fonts Bricolage Grotesque and Instrument Sans in `fonts/` (npm `@fontsource-variable/...`), `python3 -m http.server 4841`, then `python3 shoot.py` or `python3 clip.py` and join `c/*.jpg` with ffmpeg at 30 fps.
- Speed: 6.4 seconds at 720x1280 took 24 to 28 seconds on two processor cores without a graphics card.

This branch isn't merged into `main`: the website deploys from there.

## reel/: finished videos with voice, sound and effects
- One video = `reel/NAME.html` (spoken lines with times) + `reel/NAME.js` (what happens on which word). `reel.js` is the timeline: `to()`, `say()` (words pop in when spoken), `shatter()`, `flash()`, `shake()`, `endcard()`.
- `sound.py` makes every effect and the beat from numbers, so there is nothing to license. Voice sits at least 7 dB over the rest.
- `python3 -m http.server 4841` in the repo root, then in `reel/`: `python3 render.py NAME still 0,1.5,3` (contact sheet) or `python3 render.py NAME` (whole video, about 2 minutes for 30 seconds on two cores).
- Voice: on the VPS `/opt/kokoro/bin/python /opt/brainbox-shorts/voice/say.py DIR am_michael 1.14` reads DIR/lines.txt and writes voice24.wav and lines.json. Check it with whisper: names like Judge.me and Loox need helping ("Judge dot me", "Looks").
