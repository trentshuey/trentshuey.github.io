"""Draws the Skills Assessment Test Sheet (pages/skills.html), the form the faculty panel marks.

The lists come from the practice pages, so the form always offers the same pool the students
prepare: the twelve major and twelve harmonic minor keys from scales_render, and the forty
rudiments from rudiments.json. The layout follows the grading sheet in the handbook: four
major keys, four harmonic minor keys, four rudiments, and three sight-readings.

The spreadsheet script in Google Drive keeps its own copy of that layout (4 + 4 + 4 + 3 lines),
so a change to the number of lines here needs the same change there.
"""
import html
import json
import pathlib

import scales_render

RUDIMENTS = json.loads((pathlib.Path(__file__).resolve().parent / "rudiments.json").read_text(encoding="utf-8"))
e = html.escape
LINES = 4

GROUPS = [
    {"id": "major", "part": "scales", "title": "Major keys", "head": "Major keys", "one": "Major key", "suffix": " major", "pick": "Choose the key",
     "pool": [{"name": scales_render.label(k[0]), "show": scales_render.label(k[0])} for k in scales_render.MAJOR]},
    {"id": "minor", "part": "scales", "title": "Harmonic minor keys", "head": "Harmonic minor keys", "one": "Harmonic minor key", "suffix": " harmonic minor", "pick": "Choose the key",
     "pool": [{"name": scales_render.label(k[0]), "show": scales_render.label(k[0])} for k in scales_render.MINOR]},
    {"id": "rud", "part": "rud", "title": "Rudiments", "head": "Four rudiments", "one": "Rudiment", "suffix": "", "pick": "Choose the rudiment",
     "pool": [{"name": r["name"], "show": f'{r["n"]}. {r["name"]}'} for r in RUDIMENTS]},
]
SIGHT = [{"id": "timp", "name": "Timpani"}, {"id": "kbd", "name": "Keyboard"}, {"id": "snare", "name": "Snare Drum"}]
PARTS = [
    {"id": "scales", "name": "Scales", "note": "Quarter note = 100, from memory", "rule": "All 4 major and all 4 harmonic minor keys needed to pass"},
    {"id": "rud", "name": "Rudiments", "note": "From memory, eight times in succession without error", "rule": "All 4 needed to pass"},
    {"id": "sight", "name": "Sight-Reading", "note": "Read at sight on each instrument", "rule": "2 of 3 needed to pass"},
]


def data_script():
    data = {
        "lines": LINES,
        "groups": [{"id": g["id"], "part": g["part"], "title": g["title"], "head": g["head"], "one": g["one"], "suffix": g["suffix"],
                    "pool": [p["name"] for p in g["pool"]]} for g in GROUPS],
        "sight": SIGHT,
        "parts": [{"id": p["id"], "name": p["name"], "rule": p["rule"]} for p in PARTS],
    }
    text = json.dumps(data, ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c")
    return f'<script type="application/json" id="skills-data">{text}</script>'


def _marks(key, label):
    return (
        f'<div class="sk-pf" role="group" aria-label="{e(label)}" data-key="{key}">'
        f'<button type="button" id="m-{key}-P" data-v="P" aria-pressed="false">Pass</button>'
        f'<button type="button" id="m-{key}-F" data-v="F" aria-pressed="false">Fail</button></div>'
    )


def _group(g):
    rows = []
    for i in range(LINES):
        key = f'{g["id"]}-{i}'
        label = f'{g["one"]} {i + 1}'
        options = "".join(f'<option value="{e(p["name"])}">{e(p["show"])}</option>' for p in g["pool"])
        rows.append(
            f'              <div class="sk-row"><span class="sk-n">{i + 1}</span>'
            f'<select id="n-{key}" aria-label="{e(label)}"><option value="">{e(g["pick"])}</option>{options}</select>'
            f'{_marks(key, label)}</div>'
        )
    return (
        f'            <div class="sk-group" data-group="{g["id"]}">\n'
        f'              <div class="sk-gh"><h3>{e(g["head"])}</h3><span class="sk-need">All {LINES} needed to pass</span>'
        f'<button type="button" class="sk-draw" id="draw-{g["id"]}">Draw {LINES}</button></div>\n'
        + "\n".join(rows) + "\n            </div>"
    )


def _sight():
    rows = [
        f'              <div class="sk-row sk-row-sight"><span class="sk-name">{e(s["name"])}</span>{_marks("sight-" + s["id"], s["name"] + " sight-reading")}</div>'
        for s in SIGHT
    ]
    return (
        '            <div class="sk-group" data-group="sight">\n'
        '              <div class="sk-gh"><h3>Three readings</h3><span class="sk-need">2 of 3 needed to pass</span></div>\n'
        + "\n".join(rows) + "\n            </div>"
    )


def parts():
    out = []
    for p in PARTS:
        pid = p["id"]
        if pid == "sight":
            body = _sight()
        else:
            body = "\n".join(_group(g) for g in GROUPS if g["part"] == pid)
        out.append(
            f'''        <article class="jury-area on sk-part" data-part="{pid}">
          <h2><span class="jury-area-h sk-h"><span class="jury-nm">{e(p["name"])}</span><span class="jury-nt">{e(p["note"])}</span><span class="jury-st" id="st-{pid}"></span></span></h2>
          <div class="jury-area-b">
            <div class="sk-groups sk-groups-{pid}">
{body}
            </div>
            <label class="jury-fld jury-cm"><span>Comments</span><textarea id="cm-{pid}" rows="2"></textarea></label>
          </div>
        </article>'''
        )
    return "\n".join(out)


def totals():
    return "\n".join(
        f'            <div class="sk-tot"><span class="sk-tl">{e(p["name"])}</span><span class="sk-tr">{e(p["rule"])}</span><output id="res-{p["id"]}"></output></div>'
        for p in PARTS
    )
