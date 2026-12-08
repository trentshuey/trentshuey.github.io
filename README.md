# trentshuey.com

Website of Dr. Trent W. Shuey, percussionist and educator at Angelo State University.

## How the site is put together

- The finished pages (`index.html`, `about.html`, and so on) sit at the top level and are what GitHub Pages serves.
- The page text lives in `_src/pages/`. Shared pieces (the menu, footer, and keyboard graphic) live in `_src/build.py`.
- After changing anything in `_src/`, run `python3 _src/build.py` to regenerate the pages.
- Styles are in `assets/site.css`; the menu, video player, and keyboard animation are in `assets/site.js`.
- The look comes from a fish painting by Paul Thomas Shuey. `_src/paint.py` paints the brushstrokes under each page title, around the home page name, and above the footer, in the painting's colors. Each page gets its own strokes, and they stay the same from build to build.
- The typeface is Bricolage Grotesque (SIL Open Font License), served from `assets/fonts/`.

## Things that change often

- **Events:** `_src/events.py`. Each event hides itself on the site once it has ended, and gets an "Add to calendar" file in `assets/ics/` when the site is rebuilt. The home page shows the next three.
- **Concert programs:** `_src/programs.py`, newest first. Printed programs (PDF) go in `assets/docs/programs/`.
- **Rudiments:** `_src/rudiments.json` holds the notation for all 40 PAS rudiments; `_src/rudiments_render.py` draws it and `assets/site.js` plays it.
- **Scales and Modes:** `_src/scales.json` holds the skills test pattern and `assets/scales.js` draws and plays it; `_src/modes_render.py` holds the eight modes and the twelve tonics of Moersch's mode exercise and `assets/modes.js` draws and plays every stage of it. Both share the Bravura symbols in `_src/scales_glyphs.json`.
- **Polyrhythm:** `assets/polyrhythm.js` holds one beat of Xenakis's *Rebonds a* (measure 21, beat 1), counted in ninetieths of a dotted eighth, along with the eight practice steps and their wording; it draws the notation and the bubbles and plays them. The page text is `_src/pages/polyrhythm.html`. The Levels and rates tables on that page come from `_src/polyrhythm_render.py`; running `python3 _src/polyrhythm_render.py` also rebuilds the matching spreadsheet, `assets/docs/rebonds-a-measure-21-levels.xlsx` (that step needs the openpyxl package; the normal site build does not).
- **Polyrhythm Lab:** `assets/polyrhythm-lab.js` builds any polyrhythm from 2 to 16 in up to four layers, with split notes and rests; it draws the notation and bubbles, plays them, and writes out the math for whatever is on the stage. The starting presets are the `PRESETS` list at the top of that file. The page text, including the ten-step guide, is `_src/pages/polyrhythm-lab.html`. It reuses the Polyrhythm page's bubble styles in `assets/site.css`.
- **Jury sheet:** `jury.html` is the digital grade sheet for percussion juries. It is unlisted: no menu link, and `index: no` in `_src/pages/jury.html` keeps it out of the sitemap and search results. The rubric (scale, instruments, criteria, and the cut points for the suggested A to F grade) is `_src/jury.json`; `_src/jury_render.py` draws the form, and `assets/jury.js` totals the ratings, saves a sheet as a PDF, and submits it. Submitted sheets go to the jury responses spreadsheet in Google Drive through the web app address in `assets/jury-config.js`; with that left empty, the Submit button is hidden. The script that receives them, and rebuilds that student's PDF on every submission, lives with that spreadsheet (Extensions > Apps Script), not in this repository.
- **Skills test sheet:** `skills.html` is the faculty panel's grading sheet for the Skills Assessment Test, laid out like the grading sheet in the handbook: four major keys, four harmonic minor keys, four rudiments, and three sight-readings, each marked Pass or Fail. It is unlisted in the same way as the jury sheet. `_src/skills_render.py` draws the form from the key list in `_src/scales_render.py` and the rudiments in `_src/rudiments.json`; `assets/skills.js` works out the results, draws keys and rudiments at random, saves a sheet as a PDF, and submits it. It uses the same juror code and the same web app address (`assets/jury-config.js`) as the jury sheet, and its sheets land on the Skills Test tab of the same spreadsheet.
- **Ram Horns:** dates and the game schedule are in `_src/pages/ram-horns.html`, with the audition dates repeated on `_src/pages/auditions.html`. The audition music link is `ram_horns_music` in `_src/build.py`.
- **Studio handbook:** the web version is `_src/pages/handbook.html`; the PDF is `assets/docs/asu-percussion-studio-handbook.pdf`.
- **Visitor count:** set `GOATCOUNTER_CODE` in `_src/build.py` once the GoatCounter account exists.

## Small text fixes

A quick typo fix can be made directly in the finished `.html` file on GitHub. Make the same change in `_src/pages/` too, or the next rebuild will undo it.

## Addresses

Pages are served without the `.html` ending, so `about.html` is reachable at `/about`. The memorial page stays at `/paul`, the same address as on the old site.
