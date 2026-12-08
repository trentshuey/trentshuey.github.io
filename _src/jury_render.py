"""Draws the Percussion Jury Sheet form (pages/jury.html) from jury.json.

jury.json holds the rubric: the 4-3-2-1 scale, the five department assessment
categories, the cut points for the suggested letter grade, and the five instruments with their criteria. Change the wording there,
rebuild, and the form, its saved PDF and the summary all follow. The spreadsheet
script in Google Drive keeps its own copy of the instrument and criterion names,
so a change to those names needs the same change there.
"""
import html
import json
import pathlib

DATA = json.loads((pathlib.Path(__file__).resolve().parent / "jury.json").read_text(encoding="utf-8"))
CATS = {c["id"]: c["name"] for c in DATA["categories"]}
e = html.escape


def data_script():
    text = json.dumps(DATA, ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c")
    return f'<script type="application/json" id="jury-rubric">{text}</script>'


def scale():
    return "\n".join(
        f'          <div class="jury-sc"><b>{s["score"]}</b><p><strong>{e(s["label"])}</strong>{e(s["text"])}</p></div>'
        for s in DATA["scale"]
    )


def areas():
    out = []
    for a in DATA["areas"]:
        aid = a["id"]
        rows = []
        for c in a["criteria"]:
            key = f'{aid}_{c["cat"]}'
            buttons = "".join(
                f'<button type="button" id="r-{key}-{s["score"]}" data-v="{s["score"]}" aria-pressed="false" '
                f'aria-label="{s["score"]}, {e(s["label"])}">{s["score"]}</button>'
                for s in DATA["scale"]
            )
            rows.append(
                f'            <div class="jury-crit" data-key="{key}"><div class="jury-cn"><strong>{e(c["name"])}</strong>'
                f'<em>{CATS[c["cat"]]}</em></div><p class="jury-lk">{e(c["look"])}</p>'
                f'<div class="jury-rate" role="group" aria-label="{e(a["name"])}: {e(c["name"])}">{buttons}'
                f'<span class="jury-lv" id="lv-{key}"></span></div></div>'
            )
        note = f'<span class="jury-nt">{e(a["note"])}</span>' if a["note"] else '<span class="jury-nt"></span>'
        out.append(
            f'''        <article class="jury-area" data-area="{aid}">
          <h2><label class="jury-area-h" for="on-{aid}"><input type="checkbox" id="on-{aid}" aria-label="Include {e(a["name"])}" aria-controls="b-{aid}"><span class="jury-box" aria-hidden="true"></span><span class="jury-nm">{e(a["name"])}</span>{note}<span class="jury-st" id="st-{aid}">Not included</span></label></h2>
          <div class="jury-area-b" id="b-{aid}" hidden>
            <label class="jury-fld"><span>Repertoire</span><input id="rep-{aid}" type="text" autocomplete="off"></label>
{chr(10).join(rows)}
            <label class="jury-fld jury-cm"><span>Comments</span><textarea id="cm-{aid}" rows="3"></textarea></label>
          </div>
        </article>'''
        )
    return "\n".join(out)


def grade_key():
    """The cut points in words: A 3.5 to 4.0, B 2.5 to 3.4, and so on."""
    parts, top = [], 4.0
    grades = DATA["grades"]
    for i, g in enumerate(grades):
        if i == len(grades) - 1:
            parts.append(f'{g["letter"]} below {top + 0.1:.1f}')
        else:
            parts.append(f'{g["letter"]} {g["min"]:.1f} to {top:.1f}')
        top = round(g["min"] - 0.1, 1)
    return ", ".join(parts)


def cats():
    return "\n".join(
        f'            <div class="jury-cat"><span class="jury-cl">{e(c["name"])}</span><span class="jury-meter"><i id="m-{c["id"]}"></i></span><output id="a-{c["id"]}"></output></div>'
        for c in DATA["categories"]
    )
