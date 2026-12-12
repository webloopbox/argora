# Argora — demo film (Remotion)

A ~110 s product film, cut from **scripted 4K screen recordings** of the real
app. There is no manual screen capture and no hand-keyed animation:

- `recorder/` drives the running app with Playwright, captures it through CDP
  at 3840×2160 / 60 fps, and logs every cursor position, click, camera intent,
  speed ramp and named beat to a sidecar JSON next to each clip.
- The Remotion edit reads those logs: a spring-smoothed **virtual camera**
  pushes in on whatever the recording pointed it at, a drawn **cursor** with
  click rings replaces the missing system pointer, waits on AI models are
  **speed-ramped**, and **sound effects** follow the camera and the clicks.
- Re-record a scene and its cut, camera and sound move with it.

```
video/
├── recorder/
│   ├── lib.mjs              ← capture, cursor/camera logging, clip assembly
│   └── record.mjs           ← the seven scenes, demo-state reset
├── scripts/
│   ├── generate-sfx.py      ← synthesises public/sfx/*.wav (no samples)
│   ├── generate-music.py    ← synthesises the lo-fi score, public/music/lofi.wav
│   ├── music-cues.ts        ← film-time cues the score is arranged against
│   └── generate-voiceover.mjs ← ElevenLabs narration (second stage)
├── src/
│   ├── data/script.mjs      ← cuts, speed ramps, titles, sound accents, narration
│   ├── lib/clip.ts          ← time map, camera springs, cursor, auto SFX
│   ├── lib/film.ts          ← scene placement and overlaps
│   └── components/          ← ClipScene, Intro, OutroCard, KineticTitle, Cursor, Sfx
└── public/{clips,sfx,music,audio}/
```

## 1. Record

Needs the API (`pnpm dev:api`) and web app (`pnpm dev:web`) running, the AGI
debate seeded (`pnpm seed:agi:en`) and at least one LLM provider configured.

```bash
cd video
npm install
npm run record                      # resets demo state, records all 7 scenes
node recorder/record.mjs s4-lasso   # re-record one scene (no reset)
node recorder/record.mjs --reset    # only put the debate back to its seeded state
```

The reset deletes just what the demo account (`demo-owner-en@brainstorm.test`,
which owns no seeded arguments or votes in that debate) added in earlier takes.
Scenes build on each other (the AI reply answers the argument added in
`s2-contribute`), so after editing an early scene re-run the full set.

Recording uses a GPU-accelerated headless Chromium; the console prints the
captured frame pacing per scene.

## 2. Sound

```bash
npm run sfx        # uv run --with numpy scripts/generate-sfx.py
```

Whooshes for push-ins and pull-outs, a swell for slow drifts, a panned swoosh
for cuts, mouse clicks, a warm "thock" when a node or dialog lands, a riser and
a sub hit for the logo, word ticks for titles. All synthesised from filtered
noise and sines, so nothing sounds like a stock instrument.

## 3. Music

```bash
npm run music      # after any change to the cut
```

A quiet lo-fi bed, also synthesised: an FM electric piano on a ii-V-I-VI
loop in C, sine bass, soft kick, brushed snare, swung hats, tape wobble and
vinyl crackle. It is arranged against the edit: one muffled bar of keys,
the beat drops on the logo hit, and the drums stop under the closing card
while a last chord rings out. Because those cues come from the cut, re-run
it whenever scene timing changes. Level: `music.volume` in `script.mjs`.

## 4. Preview and render

```bash
npm run studio          # scrub the film live
npm run render:draft    # half-res check render
npm run render          # out/argora-demo.mp4, 1080p60, H.264 + AAC
npm run master          # out/argora-demo-master.mp4: audio at -16 LUFS for YouTube
npm run readme-media    # the repository README's animations (docs/assets/screens/*.webp)
```

The README animations (`src/readme/`) are cut from the same recordings: the
lasso scene under the film's camera, and fixed crops of the add-argument
panel for the AI draft and the duplicate gate.

## 5. Voiceover (optional)

Each scene in `src/data/script.mjs` carries a `narration` line.

```bash
cp .env.example .env    # ELEVENLABS_API_KEY (+ optional voice/model)
npm run voiceover       # writes public/audio/<id>.mp3, updates audio-present.mjs
```

A scene's voiceover starts with the scene. Scene length comes from the
recording and its speed ramps, not from the audio: if a line runs long, slow
that scene down (`rate`, or a `speed` range) rather than trimming the line.

## Editing the film

- **Cuts:** `from` / `to` name marks logged by the recorder (`rec.mark(...)`),
  with optional offsets in seconds.
- **Pacing:** plain navigation plays at 1.25×, typing at 2.6×, model waits at
  whatever the recorder set; override any range with `speed: [{ from, to, rate }]`.
- **Camera:** set in the recorder (`rec.cam(target, { zoom, follow, ease })`).
  `camHold` keeps a scene's opening framing for a moment.
- **Colour:** the film adds no green or red of its own; in the footage they
  keep their product meaning (For / Against).
