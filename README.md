# VisionAid: Eye Disease Simulator (web)

Live: https://gps-taylor.github.io/eds-tablet/

Shows patients and families what an eye condition looks like from the inside, what treatment protects, and lets them take it home. No build step, no patient data.

| Where | What |
|---|---|
| `public/` | The app. Plain HTML, CSS and JavaScript, no build step. `engine.js` draws, `data.js` holds conditions and copy, `app.js` runs screens, `account.js` runs accounts. |
| `worker/index.js` | The server (Cloudflare Worker): who has paid, exam-room tablets, clinic settings, activity counts, billing webhooks. |
| `worker/pro.txt` | Paid content: two futures and treatment comparisons. Sent only to subscribed practices. |
| `public/demo.js` | Pretend accounts for the preview site. Never uploaded to the live service. |
| `test/api.test.mjs` | 51 checks on the server. Run `npm test`. No real keys needed. |
| `SETUP.md` | How to go live. |

## Free and paid
Free for everyone: all 15 conditions under *See it*, stories, the student material, and every take-home link. Glaucoma and cataract are fully open as the free sample. The clinic plan adds two futures, options and take-home for the rest, the prescription view, the waiting-room loop, clinic branding and exam-room tablets.

## How the simulation works
- **Focus** is calculated: dioptres × pupil size, using a depth map for every photo. Nearsighted blur affects far objects only; presbyopia affects near ones only.
- **Field loss** follows the point of gaze and is filled in from the surroundings, not blacked out, in line with how patients describe it (Crabb 2013, Taylor 2018).
- **Color** uses the Machado 2009 model. **Night lights** are drawn as light, so halos, streaks and ghosts behave.
- Severity steps, "Two futures" and option pictures are design judgments, **not validated measurements or forecasts**.

## Before clinical or commercial use
Have a clinician and counsel review `data.js` and `worker/pro.txt`: option descriptions, take-home actions, urgent-symptom wording and the futures curves.

## Privacy
Display settings stay on the device. The server stores practice name, phone, booking link, connected tablets and daily counts of what was shown. Clerk stores staff accounts and billing. A take-home link carries the condition, chosen actions and visit timing, with no patient identifiers. Camera video never leaves the device.

## Credits
Photos from Unsplash (Unsplash License), some edited: Jelly Marketing, Vitaly Gariev, Hendrik Morkel, Clay Banks, National Cancer Institute, Diane Picchiottino, Jose Aragones, Maksat Artelbay, Olek Buzunov and others. Typeface: Atkinson Hyperlegible Next (Braille Institute, OFL). QR code: qrcode-generator (MIT). Depth maps: Depth Anything V2 Small (Apache 2.0).
