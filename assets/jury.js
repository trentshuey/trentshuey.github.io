/* Percussion Jury Sheet (jury.html)

   The form itself is drawn by _src/jury_render.py from _src/jury.json. This file:
     - keeps one student's sheet as a draft in this browser,
     - totals the ratings (each instrument, each department category, overall),
     - saves the sheet as a PDF without any outside library (Fira Sans is embedded
       from assets/jury-fonts.json, SIL Open Font License),
     - submits the sheet to the jury records spreadsheet (address in assets/jury-config.js). */
(function () {
  'use strict';
  var rubricEl = document.getElementById('jury-rubric');
  if (!rubricEl) return;
  var R = JSON.parse(rubricEl.textContent);
  var KEY = 'perc-jury-draft-v1', CODE_KEY = 'perc-jury-code';
  var ENDPOINT = String(window.JURY_ENDPOINT || '').trim().replace(/\/a\/macros\/[^/]+\/s\//, '/macros/s/');
  var $ = function (id) { return document.getElementById(id); };
  var CATNAME = {}; R.categories.forEach(function (c) { CATNAME[c.id] = c.name; });
  var LEVEL = {}; R.scale.forEach(function (s) { LEVEL[s.score] = s.label; });
  var juror = { code: '', ok: false };

  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function newId() { return 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function fresh(keep) {
    keep = keep || {};
    return { id: newId(), student: '', juror: keep.juror || '', date: keep.date || today(), term: keep.term || '', on: {}, scores: {}, rep: {}, cm: {}, general: '', grade: '', signature: '', sent: null };
  }
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (s && typeof s === 'object' && s.scores && s.on) return Object.assign(fresh(), s);
    } catch (e) {}
    return null;
  }
  var S = load() || fresh();
  var saveT = null;
  function persist() { clearTimeout(saveT); saveT = setTimeout(function () { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }, 250); }

  // ---------- scoring ----------
  function avg(keys) {
    var n = 0, t = 0;
    keys.forEach(function (k) { var v = S.scores[k]; if (v >= 1 && v <= 4) { t += v; n++; } });
    return n ? Math.round(t * 10 / n) / 10 : null;   // one decimal; a half rounds up, the same as the spreadsheet
  }
  /** The suggested letter for an average, from the cut points in jury.json. */
  function gradeFor(v) {
    if (v == null) return '';
    var tenths = Math.round(v * 10);
    for (var i = 0; i < R.grades.length; i++) if (tenths >= Math.round(R.grades[i].min * 10)) return R.grades[i].letter;
    return '';
  }
  function gradeKey() {
    var parts = [], top = 4;
    R.grades.forEach(function (g, i) {
      parts.push(i === R.grades.length - 1 ? g.letter + ' below ' + (top + 0.1).toFixed(1) : g.letter + ' ' + g.min.toFixed(1) + ' to ' + top.toFixed(1));
      top = Math.round(g.min * 10 - 1) / 10;
    });
    return parts.join(', ');
  }
  function fmt(v) { return v == null ? '' : v.toFixed(1); }
  function areaKeys(a) { return a.criteria.map(function (c) { return a.id + '_' + c.cat; }); }
  function onAreas() { return R.areas.filter(function (a) { return !!S.on[a.id]; }); }
  function catKeys(cat) { return onAreas().map(function (a) { return a.id + '_' + cat; }); }
  function allKeys() { return [].concat.apply([], onAreas().map(areaKeys)); }
  function rated(a) { return areaKeys(a).filter(function (k) { return S.scores[k] >= 1; }).length; }
  function summary() {
    var out = { areas: [], cats: {}, overall: avg(allKeys()), ratings: 0, gaps: [] };
    R.areas.forEach(function (a) {
      var on = !!S.on[a.id], n = on ? rated(a) : 0;
      out.ratings += n;
      var used = on && (n > 0 || !!(S.rep[a.id] || '').trim() || !!(S.cm[a.id] || '').trim());
      out.areas.push({ area: a, on: on, rated: n, avg: on ? avg(areaKeys(a)) : null, used: used });
      if (on && n < a.criteria.length) out.gaps.push(a.name);
    });
    R.categories.forEach(function (c) { out.cats[c.id] = avg(catKeys(c.id)); });
    out.grade = gradeFor(out.overall);
    return out;
  }
  function dateText() {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(S.date || '');
    return m ? Number(m[2]) + '/' + Number(m[3]) + '/' + m[1] : (S.date || '');
  }
  /** What is sent to the jury records: only checked instruments and their ratings. */
  function payload() {
    var p = { id: S.id, student: S.student.trim(), juror: S.juror.trim(), date: dateText(), term: S.term.trim(), on: {}, scores: {}, rep: {}, cm: {},
      general: S.general.trim(), grade: S.grade.trim(), signature: S.signature.trim() };
    onAreas().forEach(function (a) {
      p.on[a.id] = true;
      areaKeys(a).forEach(function (k) { if (S.scores[k] >= 1) p.scores[k] = S.scores[k]; });
      if ((S.rep[a.id] || '').trim()) p.rep[a.id] = S.rep[a.id].trim();
      if ((S.cm[a.id] || '').trim()) p.cm[a.id] = S.cm[a.id].trim();
    });
    return p;
  }
  function stamp() {
    var s = JSON.stringify(payload()), h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h.toString(36) + '.' + s.length;
  }

  // ---------- render ----------
  function paint() {
    var sm = summary();
    sm.areas.forEach(function (x) {
      var a = x.area, st = $('st-' + a.id);
      st.textContent = !x.on ? 'Not included' : (x.rated < a.criteria.length ? x.rated + ' of ' + a.criteria.length + ' rated' : 'Average ' + fmt(x.avg));
      st.classList.toggle('done', x.on && x.rated === a.criteria.length);
      a.criteria.forEach(function (c) {
        var k = a.id + '_' + c.cat, v = S.scores[k];
        [4, 3, 2, 1].forEach(function (n) { $('r-' + k + '-' + n).setAttribute('aria-pressed', v === n ? 'true' : 'false'); });
        $('lv-' + k).textContent = v ? LEVEL[v] : '';
      });
      $('on-' + a.id).checked = x.on;
      $('b-' + a.id).hidden = !x.on;
      $('b-' + a.id).parentNode.classList.toggle('on', x.on);
    });
    R.categories.forEach(function (c) {
      var v = sm.cats[c.id];
      $('a-' + c.id).textContent = fmt(v);
      $('m-' + c.id).style.width = (v ? v / 4 * 100 : 0) + '%';
    });
    $('a-overall').textContent = sm.overall == null ? '0.0' : fmt(sm.overall);
    $('a-grade').textContent = sm.grade;
    var use = $('btn-usegrade');
    use.hidden = !sm.grade || S.grade.trim().toUpperCase() === sm.grade;
    use.textContent = sm.grade ? 'Use the suggested grade: ' + sm.grade : '';
    var included = sm.areas.filter(function (x) { return x.on; }).length;
    var t = $('tally');
    t.textContent = '';
    if (!included) { t.textContent = 'Check the instruments this student performs to begin.'; return; }
    var add = function (tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; el.textContent = text; t.appendChild(el); };
    add('strong', '', sm.ratings + (sm.ratings === 1 ? ' rating' : ' ratings'));
    t.appendChild(document.createTextNode(' across ' + included + (included === 1 ? ' instrument' : ' instruments') + (sm.overall == null ? '' : ' · overall ' + fmt(sm.overall))));
    if (sm.gaps.length) add('span', 'gap', ' · unrated lines in ' + sm.gaps.join(', '));
    if (S.sent) {
      if (S.sent.stamp === stamp()) add('span', 'sent', ' · submitted ' + S.sent.at);
      else add('span', 'gap', ' · changed since it was submitted at ' + S.sent.at);
    }
  }
  function fill() {
    $('f-student').value = S.student; $('f-juror').value = S.juror; $('f-date').value = S.date; $('f-term').value = S.term;
    $('f-general').value = S.general; $('f-grade').value = S.grade; $('f-signature').value = S.signature;
    R.areas.forEach(function (a) { $('rep-' + a.id).value = S.rep[a.id] || ''; $('cm-' + a.id).value = S.cm[a.id] || ''; });
    paint();
  }
  function say(text) { $('msg').textContent = text || ''; }
  function closePrompts() { $('confirm').hidden = true; $('gapconfirm').hidden = true; }

  // ---------- events ----------
  [['f-student', 'student'], ['f-juror', 'juror'], ['f-date', 'date'], ['f-term', 'term'], ['f-general', 'general'], ['f-grade', 'grade'], ['f-signature', 'signature']].forEach(function (p) {
    $(p[0]).addEventListener('input', function (e) { S[p[1]] = e.target.value; if (S.sent || p[1] === 'grade') paint(); persist(); });
  });
  $('btn-usegrade').addEventListener('click', function () {
    var g = summary().grade;
    if (!g) return;
    S.grade = g; $('f-grade').value = g; paint(); persist(); $('f-signature').focus();
  });
  R.areas.forEach(function (a) {
    $('rep-' + a.id).addEventListener('input', function (e) { S.rep[a.id] = e.target.value; if (S.sent) paint(); persist(); });
    $('cm-' + a.id).addEventListener('input', function (e) { S.cm[a.id] = e.target.value; if (S.sent) paint(); persist(); });
    $('on-' + a.id).addEventListener('change', function (e) { S.on[a.id] = e.target.checked; say(''); closePrompts(); paint(); persist(); });
  });
  function setScore(key, n) {
    if (n && S.scores[key] !== n) S.scores[key] = n; else delete S.scores[key];
    say(''); closePrompts(); paint(); persist();
  }
  document.querySelectorAll('.jury-rate').forEach(function (grp) {
    var key = grp.parentNode.getAttribute('data-key');
    grp.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-v]');
      if (b) setScore(key, Number(b.getAttribute('data-v')));
    });
    grp.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[1-4]$/.test(e.key)) {
        e.preventDefault();
        if (S.scores[key] !== Number(e.key)) setScore(key, Number(e.key));
        $('r-' + key + '-' + e.key).focus();
      } else if (e.key === '0' || e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault(); setScore(key, 0);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        var bs = Array.prototype.slice.call(grp.querySelectorAll('button')), i = bs.indexOf(document.activeElement);
        if (i >= 0) { e.preventDefault(); bs[Math.max(0, Math.min(3, i + (e.key === 'ArrowRight' ? 1 : -1)))].focus(); }
      }
    });
  });
  $('btn-new').addEventListener('click', function () { closePrompts(); $('confirm').hidden = false; $('btn-clear-yes').focus(); });
  $('btn-clear-no').addEventListener('click', function () { $('confirm').hidden = true; $('btn-new').focus(); });
  $('btn-clear-yes').addEventListener('click', function () {
    S = fresh({ juror: S.juror, date: S.date, term: S.term });
    closePrompts(); $('copybox').hidden = true;
    fill(); persist(); say('Sheet cleared for the next student.');
    window.scrollTo(0, 0); $('f-student').focus();
  });

  // ---------- text summary ----------
  function summaryText() {
    var sm = summary(), L = [];
    L.push('PERCUSSION JURY EVALUATION');
    L.push('Student: ' + S.student + '   Juror: ' + S.juror + '   Date: ' + dateText() + (S.term ? '   ' + S.term : ''));
    sm.areas.forEach(function (x) {
      if (!x.used) return;
      var a = x.area;
      L.push('');
      L.push(a.name.toUpperCase() + (x.avg == null ? '' : ' (average ' + fmt(x.avg) + ')'));
      if ((S.rep[a.id] || '').trim()) L.push('Repertoire: ' + S.rep[a.id].trim());
      a.criteria.forEach(function (c) { var v = S.scores[a.id + '_' + c.cat]; L.push('  ' + c.name + ' [' + CATNAME[c.cat] + ']: ' + (v ? v + ' ' + LEVEL[v] : 'not rated')); });
      if ((S.cm[a.id] || '').trim()) L.push('Comments: ' + S.cm[a.id].trim());
    });
    L.push('');
    L.push('DEPARTMENT ASSESSMENT (UG LG3, MUS LG2)');
    L.push(R.categories.map(function (c) { return c.name + ' ' + (fmt(sm.cats[c.id]) || 'n/a'); }).join('   '));
    L.push('Overall average: ' + (fmt(sm.overall) || 'n/a') + ' of 4' + (sm.grade ? '   Suggested grade: ' + sm.grade : ''));
    if (S.general.trim()) { L.push(''); L.push('General comments: ' + S.general.trim()); }
    L.push('');
    L.push('Jury grade: ' + S.grade + '   Signature: ' + S.signature);
    return L.join('\n');
  }
  $('btn-copy').addEventListener('click', function () {
    var text = summaryText();
    var fail = function () { $('copytext').value = text; $('copybox').hidden = false; $('copytext').focus(); $('copytext').select(); say(''); };
    try {
      navigator.clipboard.writeText(text).then(function () { $('copybox').hidden = true; say('Summary copied. Paste it into an email or document.'); }, fail);
    } catch (e) { fail(); }
  });

  // ---------- PDF writer ----------
  var FONTS = null;
  function loadFonts() {
    if (FONTS) return Promise.resolve(FONTS);
    return fetch('assets/jury-fonts.json').then(function (r) { if (!r.ok) throw new Error('fonts'); return r.json(); }).then(function (f) { FONTS = f; return f; });
  }
  function b64bytes(b64) { var s = atob(b64), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  var SUBST = { '♭': 'b', '♯': '#', '♮': '', '\t': ' ', ' ': ' ', '‑': '-', '‒': '-', '―': '-', '−': '-' };
  function gids(font, str) {
    var out = [];
    Array.from(String(str)).forEach(function (ch) {
      var g = font.cmap[ch.codePointAt(0)];
      if (g === undefined && SUBST[ch] !== undefined) { out = out.concat(gids(font, SUBST[ch])); return; }
      if (g === undefined) {
        var base = ch.normalize('NFKD').replace(/[̀-ͯ]/g, '');
        if (base && base !== ch) { out = out.concat(gids(font, base)); return; }
        g = font.cmap[63];
      }
      if (g !== undefined) out.push(g);
    });
    return out;
  }
  function textWidth(font, str, size, track) {
    var g = gids(font, str), w = 0;
    for (var i = 0; i < g.length; i++) w += font.widths[g[i]];
    return w * size / 1000 + (track || 0) * g.length;
  }
  function wrapText(font, str, size, maxW) {
    var lines = [];
    String(str).replace(/\r/g, '').split('\n').forEach(function (para) {
      var words = para.split(/\s+/).filter(Boolean), cur = '';
      if (!words.length) { lines.push(''); return; }
      words.forEach(function (w) {
        var trial = cur ? cur + ' ' + w : w;
        if (textWidth(font, trial, size) <= maxW) { cur = trial; return; }
        if (cur) { lines.push(cur); cur = ''; }
        while (textWidth(font, w, size) > maxW && w.length > 1) {
          var cut = w.length - 1;
          while (cut > 1 && textWidth(font, w.slice(0, cut), size) > maxW) cut--;
          lines.push(w.slice(0, cut)); w = w.slice(cut);
        }
        cur = w;
      });
      lines.push(cur);
    });
    return lines;
  }

  var NAVY = [0, 0.176, 0.447], INK = [0.08, 0.10, 0.14], GRAY = [0.33, 0.37, 0.43], RULE = [0.79, 0.82, 0.86], GOLD = [0.898, 0.659, 0.137], WHITE = [1, 1, 1];
  var PW = 612, PH = 792, ML = 42, MR = 42, TOP = 40, BOTTOM = 52, CW = PW - ML - MR;

  function buildPdf(fonts) {
    var F = { r: fonts.regular, b: fonts.semibold };
    var pages = [], cur = null, y = 0;
    var n2 = function (v) { return (Math.round(v * 100) / 100).toString(); };
    var col = function (c, op) { return n2(c[0]) + ' ' + n2(c[1]) + ' ' + n2(c[2]) + ' ' + op + ' '; };
    function newPage() { cur = []; pages.push(cur); y = TOP; }
    function rect(x, yy, w, h, fill, stroke, lw) {
      var s = 'q ';
      if (fill) s += col(fill, 'rg');
      if (stroke) s += col(stroke, 'RG') + n2(lw || 0.5) + ' w ';
      s += n2(x) + ' ' + n2(PH - yy - h) + ' ' + n2(w) + ' ' + n2(h) + ' re ' + (fill && stroke ? 'B' : fill ? 'f' : 'S') + ' Q';
      cur.push(s);
    }
    function hline(x1, x2, yy, c, lw) { cur.push('q ' + col(c || RULE, 'RG') + n2(lw || 0.5) + ' w ' + n2(x1) + ' ' + n2(PH - yy) + ' m ' + n2(x2) + ' ' + n2(PH - yy) + ' l S Q'); }
    function text(str, x, yy, o) {
      o = o || {};
      var f = o.bold ? 'b' : 'r', size = o.size || 9, shown = o.upper ? String(str).toUpperCase() : str, g = gids(F[f], shown);
      if (!g.length) return 0;
      var w = textWidth(F[f], shown, size, o.track);
      if (o.align === 'right') x -= w; else if (o.align === 'center') x -= w / 2;
      var hex = g.map(function (i) { return ('000' + i.toString(16)).slice(-4); }).join('');
      cur.push('BT /F' + f + ' ' + n2(size) + ' Tf ' + n2(o.track || 0) + ' Tc ' + col(o.color || INK, 'rg') + n2(x) + ' ' + n2(PH - yy) + ' Td <' + hex + '> Tj ET');
      return w;
    }
    function label(str, x, yy) { text(str, x, yy, { bold: true, size: 6.3, track: 0.7, upper: true, color: GRAY }); }
    function rule() { rect(ML, y, CW * 0.82, 2, NAVY); rect(ML + CW * 0.82, y, CW * 0.18, 2, GOLD); y += 2; }
    function contHead() {
      text('Percussion Jury Evaluation and Assessment Sheet', ML, y + 9, { bold: true, size: 9.5, color: NAVY });
      text((S.student || '') + (S.juror ? '   ·   Juror: ' + S.juror : ''), PW - MR, y + 9, { size: 8.5, align: 'right' });
      y += 15; rule(); y += 12;
    }
    function need(h) { if (y + h > PH - BOTTOM) { newPage(); contHead(); } }
    function flow(str, x, maxW, size, lead) {
      wrapText(F.r, str, size, maxW).forEach(function (ln) { need(lead); text(ln, x, y + size * 0.78, { size: size }); y += lead; });
    }
    function bar(title, right) {
      rect(ML, y, CW, 18, NAVY);
      text(title, ML + 7, y + 12.4, { bold: true, size: 9.2, track: 0.85, upper: true, color: WHITE });
      if (right) text(right, PW - MR - 7, y + 12.2, { bold: true, size: 8.4, color: WHITE, align: 'right' });
      y += 18;
    }
    var sm = summary(), x;

    newPage();
    text('Angelo State University · Percussion', ML, y + 6, { bold: true, size: 6.8, track: 1, upper: true, color: NAVY });
    text('Percussion Jury Evaluation and Assessment Sheet', ML, y + 25, { bold: true, size: 16, color: NAVY });
    y += 36;
    R.goals.forEach(function (g) { text(g[0], ML, y + 6, { bold: true, size: 7 }); text(g[1], ML + 76, y + 6, { size: 7 }); y += 9.4; });
    y += 3; rule(); y += 9;
    x = ML;
    [['Student', S.student, 0.34], ['Date', dateText(), 0.14], ['Semester and course', S.term, 0.24], ['Juror', S.juror, 0.28]].forEach(function (c) {
      var w = CW * c[2];
      label(c[0], x, y + 5);
      text(wrapText(F.b, c[1] || '', 10, w - 8)[0] || '', x, y + 18, { bold: true, size: 10 });
      hline(x, x + w - 8, y + 22.5, RULE, 0.6);
      x += w;
    });
    y += 31;
    text('Scale:', ML, y + 6, { bold: true, size: 7.2 });
    text(R.scale.map(function (s) { return s.score + ' ' + s.label; }).join('   ·   ') + '.   A rating of 4 is the expected level of performance. Only the instruments performed are shown.', ML + 24, y + 6, { size: 7.2, color: GRAY });
    y += 15;

    var C2 = ML + 132, RW = 4 * 15 + 3 * 3, C3 = PW - MR - 7 - RW, LW = C3 - C2 - 12;
    sm.areas.forEach(function (it) {
      if (!it.used) return;
      var a = it.area, rep = (S.rep[a.id] || '').trim(), cm = (S.cm[a.id] || '').trim();
      var rows = a.criteria.map(function (c) { var l = wrapText(F.r, c.look, 7.2, LW); return { c: c, lines: l, h: Math.max(22, l.length * 8.7 + 7) }; });
      var blockH = 18 + (rep ? 17 : 0) + rows.reduce(function (t, r) { return t + r.h; }, 0) + (cm ? 24 : 0);
      need(Math.min(blockH, PH - TOP - BOTTOM - 30));
      bar(a.name, it.avg == null ? 'Not rated' : 'Average ' + fmt(it.avg));
      if (rep) { label('Repertoire', ML + 7, y + 11); text(wrapText(F.r, rep, 9, CW - 80)[0], ML + 62, y + 11.6, { size: 9 }); y += 17; hline(ML, PW - MR, y); }
      rows.forEach(function (r) {
        need(r.h);
        var v = S.scores[a.id + '_' + r.c.cat], mid = y + r.h / 2;
        text(r.c.name, ML + 7, mid - 0.6, { bold: true, size: 8.3 });
        text(CATNAME[r.c.cat], ML + 7, mid + 7.4, { bold: true, size: 5.8, track: 0.7, upper: true, color: GRAY });
        var ty = mid - (r.lines.length * 8.7) / 2 + 6.4;
        r.lines.forEach(function (ln, i) { text(ln, C2, ty + i * 8.7, { size: 7.2, color: [0.14, 0.17, 0.22] }); });
        [4, 3, 2, 1].forEach(function (n, i) {
          var bx = C3 + i * 18, by = mid - 7.5, on = v === n;
          rect(bx, by, 15, 15, on ? NAVY : WHITE, on ? NAVY : [0.45, 0.47, 0.5], 0.6);
          text(String(n), bx + 7.5, by + 10.8, { bold: on, size: 9, color: on ? WHITE : [0.2, 0.22, 0.25], align: 'center' });
        });
        y += r.h; hline(ML, PW - MR, y);
      });
      if (cm) { y += 5; need(14); label('Comments', ML + 7, y + 7); flow(cm, ML + 62, CW - 69, 8.8, 11.4); y += 3; }
      y += 11;
    });

    need(83);
    bar('Department Assessment Summary', 'UG LG3 · MUS LG2');
    var cw = CW / 6; y += 6;
    R.categories.forEach(function (c, i) { label(c.name, ML + 7 + i * cw, y + 6); text(fmt(sm.cats[c.id]) || 'n/a', ML + 7 + i * cw, y + 21, { bold: true, size: 12.5 }); });
    label('Overall average', ML + 7 + 5 * cw, y + 6);
    text(fmt(sm.overall) || 'n/a', ML + 7 + 5 * cw, y + 21, { bold: true, size: 12.5, color: NAVY });
    y += 28;
    text('Each value is the average, on the 4-point scale, of that category across the instruments performed.', ML + 7, y + 6, { size: 6.9, color: GRAY });
    y += 9;
    text('Suggested grade, from the overall average: ' + gradeKey() + '.', ML + 7, y + 6, { size: 6.9, color: GRAY });
    y += 12; hline(ML, PW - MR, y); y += 10;

    if (S.general.trim()) { need(26); label('General comments', ML, y + 6); y += 11; flow(S.general.trim(), ML, CW, 9, 11.8); y += 8; }

    need(44);
    y += 4; x = ML;
    [['Jury grade', S.grade, 0.17, 15], ['Suggested grade', sm.grade, 0.19, 15], ['Juror signature', S.signature, 0.38, 11], ['Date', dateText(), 0.26, 11]].forEach(function (c) {
      var w = CW * c[2];
      label(c[0], x, y + 5);
      text(c[1] || '', x, y + 23, { bold: true, size: c[3], color: c[0] === 'Jury grade' ? NAVY : (c[0] === 'Suggested grade' ? GRAY : INK) });
      hline(x, x + w - 10, y + 28, [0.45, 0.47, 0.5], 0.7);
      x += w;
    });

    pages.forEach(function (p, i) {
      cur = p;
      text('Angelo State University · Percussion Jury Evaluation and Assessment Sheet', ML, PH - 26, { size: 6.4, color: GRAY });
      text('Page ' + (i + 1) + ' of ' + pages.length, PW - MR, PH - 26, { size: 6.4, color: GRAY, align: 'right' });
    });
    return assemble(pages, F);
  }

  function assemble(pages, F) {
    var enc = new TextEncoder(), objs = [];
    var id = function () { objs.push(null); return objs.length; };
    var put = function (i, parts) { objs[i - 1] = parts.map(function (p) { return typeof p === 'string' ? enc.encode(p) : p; }); };
    var ustr = function (s) { var h = 'FEFF'; for (var i = 0; i < s.length; i++) h += ('000' + s.charCodeAt(i).toString(16)).slice(-4); return '<' + h.toUpperCase() + '>'; };
    var catalog = id(), tree = id(), info = id(), fontRefs = {};
    Object.keys(F).forEach(function (k) {
      var f = F[k], t0 = id(), cid = id(), desc = id(), file = id(), tou = id(), bytes = b64bytes(f.b64), ps = '/' + f.psname;
      put(t0, ['<< /Type /Font /Subtype /Type0 /BaseFont ' + ps + ' /Encoding /Identity-H /DescendantFonts [' + cid + ' 0 R] /ToUnicode ' + tou + ' 0 R >>']);
      put(cid, ['<< /Type /Font /Subtype /CIDFontType2 /BaseFont ' + ps + ' /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ' + desc + ' 0 R /DW 500 /W [0 [' + f.widths.join(' ') + ']] /CIDToGIDMap /Identity >>']);
      put(desc, ['<< /Type /FontDescriptor /FontName ' + ps + ' /Flags 4 /FontBBox [' + f.bbox.join(' ') + '] /ItalicAngle 0 /Ascent ' + f.ascent + ' /Descent ' + f.descent + ' /CapHeight ' + f.capHeight + ' /StemV ' + f.stemV + ' /FontFile2 ' + file + ' 0 R >>']);
      put(file, ['<< /Length ' + bytes.length + ' /Length1 ' + bytes.length + ' >>\nstream\n', bytes, '\nendstream']);
      put(tou, ['<< /Length ' + f.tounicode.length + ' >>\nstream\n' + f.tounicode + '\nendstream']);
      fontRefs[k] = t0;
    });
    var kids = [];
    pages.forEach(function (ops) {
      var pg = id(), cs = id(), body = ops.join('\n');
      put(cs, ['<< /Length ' + body.length + ' >>\nstream\n' + body + '\nendstream']);
      put(pg, ['<< /Type /Page /Parent ' + tree + ' 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /Font << /Fr ' + fontRefs.r + ' 0 R /Fb ' + fontRefs.b + ' 0 R >> >> /Contents ' + cs + ' 0 R >>']);
      kids.push(pg + ' 0 R');
    });
    put(catalog, ['<< /Type /Catalog /Pages ' + tree + ' 0 R /Lang (en-US) /ViewerPreferences << /DisplayDocTitle true >> >>']);
    put(tree, ['<< /Type /Pages /Count ' + kids.length + ' /Kids [' + kids.join(' ') + '] >>']);
    put(info, ['<< /Title ' + ustr('Percussion Jury Evaluation' + (S.student ? ': ' + S.student : '')) + ' /Subject ' + ustr('End of Term Juried Performance') + ' >>']);
    var chunks = [enc.encode('%PDF-1.7\n'), new Uint8Array([37, 226, 227, 207, 211, 10])], off = chunks[0].length + chunks[1].length, xref = [];
    objs.forEach(function (parts, i) {
      xref.push(off);
      [enc.encode((i + 1) + ' 0 obj\n')].concat(parts, [enc.encode('\nendobj\n')]).forEach(function (c) { chunks.push(c); off += c.length; });
    });
    var xr = 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
    xref.forEach(function (o) { xr += ('000000000' + o).slice(-10) + ' 00000 n \n'; });
    xr += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + catalog + ' 0 R /Info ' + info + ' 0 R >>\nstartxref\n' + off + '\n%%EOF\n';
    chunks.push(enc.encode(xr));
    var total = chunks.reduce(function (t, c) { return t + c.length; }, 0), out = new Uint8Array(total), p = 0;
    chunks.forEach(function (c) { out.set(c, p); p += c.length; });
    return out;
  }

  function fileName() {
    var clean = function (s) { return String(s || '').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim(); };
    var st = clean(S.student), ju = clean(S.juror);
    return (st || 'Percussion') + ' - Jury Grade' + (ju ? ' - ' + ju : '') + '.pdf';
  }

  $('btn-save').addEventListener('click', function () {
    closePrompts();
    if (!S.student.trim()) { say('Add the student’s name before saving.'); $('f-student').focus(); return; }
    if (!summary().ratings) { say('Check an instrument and rate at least one line before saving.'); return; }
    var name = fileName();
    loadFonts().then(function (fonts) {
      var blob = new Blob([buildPdf(fonts)], { type: 'application/pdf' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      say('Saved ' + name);
    }).catch(function () { say('The PDF could not be made. Use Copy summary instead.'); });
  });

  // ---------- jury records (Google Drive) ----------
  function call(body) {
    var ctl = ('AbortController' in window) ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 75000) : null;   // a submit also rebuilds the student's PDF, so allow it time
    return fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
      .then(function (v) { clearTimeout(timer); return v; }, function (e) { clearTimeout(timer); throw e; });
  }
  function connectMsg(text, ok) { $('jc-msg').textContent = text; $('jury-connect').classList.toggle('ok', !!ok); }
  function fillRoster(names) {
    var dl = $('jury-roster'); dl.textContent = '';
    names.forEach(function (n) { var o = document.createElement('option'); o.value = String(n); dl.appendChild(o); });
  }
  function connect(code) {
    code = String(code || '').trim();
    if (!code) { connectMsg('Enter the juror code from Dr. Shuey.'); $('jc-code').focus(); return Promise.resolve(false); }
    connectMsg('Checking the code…'); $('jc-go').disabled = true;
    return call({ action: 'hello', code: code }).then(function (res) {
      $('jc-go').disabled = false;
      if (!res || !res.ok) {
        juror.ok = false;
        if (res && res.error === 'code') { try { localStorage.removeItem(CODE_KEY); } catch (e) {} }
        connectMsg((res && res.message) || 'That did not work. Try again.');
        return false;
      }
      juror.code = code; juror.ok = true;
      try { localStorage.setItem(CODE_KEY, code); } catch (e) {}
      fillRoster(res.roster || []);
      connectMsg('Connected. Submitted sheets go to the percussion jury records.', true);
      return true;
    }, function () {
      $('jc-go').disabled = false; juror.ok = false;
      connectMsg('The jury records could not be reached. Check the internet connection and try again.');
      return false;
    });
  }
  function submit(force) {
    closePrompts();
    if (!S.student.trim()) { say('Add the student’s name before submitting.'); $('f-student').focus(); return; }
    if (!S.juror.trim()) { say('Add your name in the Juror box before submitting.'); $('f-juror').focus(); return; }
    var sm = summary();
    if (!sm.ratings) { say('Check an instrument and rate at least one line before submitting.'); return; }
    if (!juror.ok) { say('Enter the juror code at the top of the page first.'); $('jc-code').focus(); return; }
    if (sm.gaps.length && !force) {
      $('gaptext').textContent = 'Some lines are not rated in ' + sm.gaps.join(', ') + '. Submit the sheet as it is?';
      $('gapconfirm').hidden = false; $('btn-gap-yes').focus(); say('');
      return;
    }
    var sent = stamp();
    say('Submitting…'); $('btn-submit').disabled = true;
    call({ action: 'submit', code: juror.code, sheet: payload() }).then(function (res) {
      if (res && res.ok) {
        S.sent = { at: res.time || 'just now', stamp: sent };
        persist(); paint();
        say('Submitted for ' + S.student.trim() + ' at ' + S.sent.at + '. Start the next student when you are ready.');
      } else if (res && res.error === 'code') {
        juror.ok = false; connectMsg('The juror code was not accepted. Enter it again.');
        say('The juror code was not accepted. Enter it again at the top of the page, then submit.');
      } else {
        say((res && res.message) || 'The sheet was not saved. Try again.');
      }
    }, function () {
      say('The sheet could not be sent, and it is still here. Check the connection and submit again, or save a PDF as a backup.');
    }).then(function () { $('btn-submit').disabled = false; });
  }
  $('btn-gap-no').addEventListener('click', function () { $('gapconfirm').hidden = true; $('btn-submit').focus(); });
  $('btn-gap-yes').addEventListener('click', function () { submit(true); });
  $('btn-submit').addEventListener('click', function () { submit(false); });
  $('jc-go').addEventListener('click', function () { connect($('jc-code').value); });
  $('jc-code').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); connect($('jc-code').value); } });

  if (ENDPOINT) {
    $('jury-connect').hidden = false;
    $('btn-submit').hidden = false;
    var saved = '';
    try { saved = localStorage.getItem(CODE_KEY) || ''; } catch (e) {}
    if (saved) { $('jc-code').value = saved; connect(saved); }
  } else {
    $('jury-offline').hidden = false;
    $('btn-save').className = 'btn btn-dark';
    $('jury-private').textContent = 'Nothing typed here is uploaded or shared. The draft stays in this browser until you start a new student.';
  }
  fill();
})();
