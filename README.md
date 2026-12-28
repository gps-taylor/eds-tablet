# VisionAid: Eye Disease Simulator (web)

Live: https://gps-taylor.github.io/eds-tablet/

Shows patients and families what an eye condition looks like from the inside, what treatment protects, and lets them take it home. Static site, no build step, no server, no patient data.

| File | What it does |
|---|---|
| `engine.js` | WebGL2 vision engine. One scene, two sets of eyes, one dividing line. |
| `data.js` | Scenes, 15 conditions, wording, options, sources. **Edit copy and clinical settings here.** |
| `app.js` | Screens, story player, take-home plan, quiz, practice tools. |
| `app.css` | Visual system. |
| `sw.js` | Works offline after the first visit. Change `V` when images change. |

## How the simulation works
- **Focus** is calculated: dioptres × pupil size, using a depth map for every photo. Nearsighted blur affects far objects only; presbyopia affects near ones only.
- **Field loss** follows the point of gaze and is filled in from the surroundings, not blacked out, in line with how patients describe it (Crabb 2013, Taylor 2018).
- **Color** uses the Machado 2009 model. **Night lights** are drawn as light, so halos, streaks and ghosts behave.
- Severity steps, "Two futures" and option pictures are design judgments, **not validated measurements or forecasts**.

## Before clinical or commercial use
Have a clinician and counsel review `data.js`: option descriptions, take-home actions, urgent-symptom wording and the futures curves.

## Privacy
Only display settings, practice name and phone, and usage counts are saved, on the device. A take-home link carries the condition, chosen actions and visit timing, with no patient identifiers. Camera video never leaves the device.

## Credits
Photos from Unsplash (Unsplash License), some edited: Jelly Marketing, Vitaly Gariev, Hendrik Morkel, Clay Banks, National Cancer Institute, Diane Picchiottino, Jose Aragones, Maksat Artelbay, Olek Buzunov and others. Typeface: Atkinson Hyperlegible Next (Braille Institute, OFL). QR code: qrcode-generator (MIT). Depth maps: Depth Anything V2 Small (Apache 2.0).
