# EDS Companion — Interactive Prototype

A fully interactive web prototype of the Eye Disease Simulator (EDS) tablet companion app. Single-file HTML; drop it on any static host.

## Quick start — deploy to GitHub Pages

1. Create a new public repo on GitHub (e.g. `eds-companion`).
2. Add `index.html` to the repo root and commit.
3. In the repo, go to **Settings → Pages**.
4. Under **Source**, pick **Deploy from a branch**, branch **main**, folder **/ (root)**, and Save.
5. Within ~60 seconds your prototype is live at `https://<your-username>.github.io/eds-companion/`.

That's it. No build step, no dependencies, no bundler.

## What's in the prototype

Nine screens with real transitions and persistent state:

- **Sign in** — Apple / Google / email-link style.
- **Home** — six disease cards with live-rendered vision-effect preview thumbnails, filter chips, floating glass tab bar.
- **Disease detail** — large live preview with stage slider + segmented control (Early / Moderate / Advanced). The preview updates as you drag.
- **Environment picker** — horizontal scroll of seven environments (your room, classroom, driving, kitchen, grocery, reading, faces).
- **Live experience** — full-bleed view with the vision effect composited over the scene, auto-hiding Liquid-Glass controls, stage slider, press-and-hold Compare button, environment switcher, overflow menu.
- **Gaze calibration** — animated 9-dot sequence.
- **Recents** — recently used disease + environment combos, stored in localStorage, with one-tap relaunch.
- **Account** — practice info, linked headsets, branding.
- **Settings** — toggles for narration, auto-hide, haptics, motion, gaze, display options. All persist to localStorage.

## Real features, not clickable mockups

- **Vision-effect engine** (SVG + CSS composite layers): AMD central scotoma with gentle center blur, glaucoma peripheral vignette, diabetic retinopathy with scattered blot overlays and drifting floaters, cataract with yellow-brown tint + glare bloom, retinitis pigmentosa with tight tunnel + desaturation, XLRS with central scotoma + spoke-wheel pattern. Intensity scales smoothly 0–100.
- **Camera passthrough** — `getUserMedia` gets the rear-camera feed on supported devices; graceful fallback to a scene image if denied.
- **Device motion panning** — iPad / tablet tilt pans the virtual environment (requires permission on iOS 13+); desktop falls back to drag-to-pan.
- **Compare button** — press and hold to see normal vision; release to return to the simulated condition.
- **Narration** — short scripted line per disease × stage.
- **Keyboard shortcuts** — Arrow keys / Esc for nav, `C` to hold Compare in the live view.
- **Dark mode** — tracks system preference automatically.

## Known prototype caveats

- Images load from Unsplash's CDN. If offline, scene imagery won't appear but the UI and effects still work.
- iOS Safari requires a user-tap to grant device-orientation permission. The prototype requests it on first entry to the live view.
- The "driving" environment uses a still image with Ken Burns–style panning. Swap for an mp4 by setting the environment `kind: 'video'` with a `src` and wiring `#live-video`.
- Gaze tracking in the current build is a visual placeholder (the calibration flow runs, but scotomas don't yet follow the user's eyes). The hook is in place — swap in MediaPipe Iris or ARKit face tracking for the real version.

## Design direction

Follows Apple's current iPadOS language: Liquid-Glass floating controls, generous whitespace, SF Pro / Inter typography, a single teal accent (`#0E7C86`), landscape-first. Three taps from launch to live view.

## File layout

```
.
├── index.html    # the entire app
└── README.md     # this file
```

That's by design — the whole prototype is a single self-contained HTML file for drop-anywhere hosting. If you want to split out CSS/JS later, the `<style>` and `<script>` blocks are clearly delimited.

## Next steps

- Swap Unsplash URLs for your own captured 360° images or short 4K video loops of real environments.
- Wire real iris-tracking (MediaPipe or ARKit) into `startCamera()` + `applyFxTo()` so AMD / XLRS scotomas follow the user's gaze.
- Add a waiting-room loop mode that auto-cycles conditions over environments.
- Instrument sessions (which conditions, stages, environments) for the practice admin's dashboard.
