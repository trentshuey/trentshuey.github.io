/* Skills Assessment Test Sheet (skills.html)

   The form is drawn by _src/skills_render.py. This file:
     - keeps one student's sheet as a draft in this browser,
     - works out the three part results and the test result from the Pass and Fail marks,
     - draws keys and rudiments at random when a juror asks,
     - saves the sheet as a PDF without any outside library (Fira Sans is embedded
       from assets/jury-fonts.json, SIL Open Font License),
     - submits the sheet to the same records spreadsheet as the jury sheet
       (address in assets/jury-config.js), where it lands on the Skills Test tab. */
(function () {
  'use strict';
  var dataEl = document.getElementById('skills-data');
  if (!dataEl) return;
  var D = JSON.parse(dataEl.textContent);
  var KEY = 'perc-skills-draft-v1', CODE_KEY = 'perc-jury-code';   // the juror code is shared with the jury sheet
  var ENDPOINT = String(window.JURY_ENDPOINT || '').trim().replace(/\/a\/macros\/[^/]+\/s\//, '/macros/s/');
  var $ = function (id) { return document.getElementById(id); };
  var juror = { code: '', ok: false };
  var LINES = [];   // every line on the sheet, in order
  D.groups.forEach(function (g) { for (var i = 0; i < D.lines; i++) LINES.push({ key: g.id + '-' + i, group: g, i: i, part: g.part }); });
  D.sight.forEach(function (s) { LINES.push({ key: 'sight-' + s.id, sight: s, part: 'sight' }); });
  var WORD = { P: 'Pass', F: 'Fail' };

  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function newId() { return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function blankNames() { var n = {}; D.groups.forEach(function (g) { n[g.id] = []; for (var i = 0; i < D.lines; i++) n[g.id].push(''); }); return n; }
  function fresh(keep) {
    keep = keep || {};
    return { id: newId(), student: '', juror: keep.juror || '', date: keep.date || today(), term: keep.term || '', names: blankNames(), marks: {}, cm: {}, general: '', sent: null };
  }
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (s && typeof s === 'object' && s.marks && s.names) {
        var out = Object.assign(fresh(), s), names = blankNames();
        D.groups.forEach(function (g) { for (var i = 0; i < D.lines; i++) names[g.id][i] = String((s.names[g.id] || [])[i] || ''); });
        out.names = names;
        return out;
      }
    } catch (e) {}
    return null;
  }
  var S = load() || fresh();
  var saveT = null;
  function persist() { clearTimeout(saveT); saveT = setTimeout(function () { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }, 250); }

  // ---------- results ----------
  function word(key) { return WORD[S.marks[key]] || ''; }
  function count(list, v) { return list.filter(function (x) { return x === v; }).length; }
  /** Every line must pass: one Fail decides it, and it stays undecided until every line is marked. */
  function allPass(marks) { return count(marks, 'Fail') ? 'Fail' : (count(marks, 'Pass') === marks.length ? 'Pass' : ''); }
  function twoOfThree(marks) { return count(marks, 'Pass') >= 2 ? 'Pass' : (count(marks, 'Fail') >= 2 ? 'Fail' : ''); }
  function partLines(part) { return LINES.filter(function (l) { return l.part === part; }); }
  function results() {
    var marks = function (part) { return partLines(part).map(function (l) { return word(l.key); }); };
    var r = { scales: allPass(marks('scales')), rud: allPass(marks('rud')), sight: twoOfThree(marks('sight')) };
    r.all = allPass([r.scales, r.rud, r.sight]);
    r.marked = LINES.filter(function (l) { return word(l.key); }).length;
    r.open = D.parts.filter(function (p) { return !r[p.id]; }).map(function (p) { return p.name; });   // parts not decided yet
    return r;
  }
  function dateText() {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(S.date || '');
    return m ? Number(m[2]) + '/' + Number(m[3]) + '/' + m[1] : (S.date || '');
  }
  /** What is sent to the records: the keys and rudiments named, and each mark. */
  function payload() {
    var p = { id: S.id, student: S.student.trim(), juror: S.juror.trim(), date: dateText(), term: S.term.trim(), lines: {}, sight: {}, cm: {}, general: S.general.trim() };
    D.groups.forEach(function (g) {
      p.lines[g.id] = [];
      for (var i = 0; i < D.lines; i++) p.lines[g.id].push({ name: S.names[g.id][i] || '', mark: S.marks[g.id + '-' + i] || '' });
    });
    D.sight.forEach(function (s) { p.sight[s.id] = S.marks['sight-' + s.id] || ''; });
    D.parts.forEach(function (x) { p.cm[x.id] = (S.cm[x.id] || '').trim(); });
    return p;
  }
  function stamp() {
    var s = JSON.stringify(payload()), h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h.toString(36) + '.' + s.length;
  }

  // ---------- render ----------
  function showResult(el, v, started) {
    el.textContent = v || (started ? 'Incomplete' : '');
    el.className = v === 'Pass' ? 'pass' : (v === 'Fail' ? 'fail' : 'open');
  }
  function paint() {
    var r = results();
    LINES.forEach(function (l) {
      $('m-' + l.key + '-P').setAttribute('aria-pressed', S.marks[l.key] === 'P' ? 'true' : 'false');
      $('m-' + l.key + '-F').setAttribute('aria-pressed', S.marks[l.key] === 'F' ? 'true' : 'false');
    });
    D.groups.forEach(function (g) {
      var any = false, named = false;
      for (var i = 0; i < D.lines; i++) { if (S.marks[g.id + '-' + i]) any = true; if (S.names[g.id][i]) named = true; }
      var b = $('draw-' + g.id);
      b.hidden = any;   // once a line is marked, the draw is fixed
      b.textContent = (named ? 'Draw again' : 'Draw ' + D.lines);
    });
    D.parts.forEach(function (p) {
      var lines = partLines(p.id), n = lines.filter(function (l) { return word(l.key); }).length, st = $('st-' + p.id);
      st.textContent = r[p.id] || (n + ' of ' + lines.length + ' marked');
      st.classList.toggle('done', !!r[p.id]);
      showResult($('res-' + p.id), r[p.id], n > 0);
    });
    showResult($('res-all'), r.all, r.marked > 0);
    var t = $('tally');
    t.textContent = '';
    if (!r.marked) { t.textContent = 'Mark each line Pass or Fail to begin.'; return; }
    var add = function (tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; el.textContent = text; t.appendChild(el); };
    add('strong', '', r.marked + ' of ' + LINES.length + ' lines marked');
    if (r.all) t.appendChild(document.createTextNode(' · test result ' + r.all));
    else if (r.open.length) add('span', 'gap', ' · not decided yet: ' + r.open.join(', '));
    if (S.sent) {
      if (S.sent.stamp === stamp()) add('span', 'sent', ' · submitted ' + S.sent.at);
      else add('span', 'gap', ' · changed since it was submitted at ' + S.sent.at);
    }
  }
  function fill() {
    $('f-student').value = S.student; $('f-juror').value = S.juror; $('f-date').value = S.date; $('f-term').value = S.term; $('f-general').value = S.general;
    D.groups.forEach(function (g) { for (var i = 0; i < D.lines; i++) $('n-' + g.id + '-' + i).value = S.names[g.id][i] || ''; });
    D.parts.forEach(function (p) { $('cm-' + p.id).value = S.cm[p.id] || ''; });
    paint();
  }
  function say(text) { $('msg').textContent = text || ''; }
  function closePrompts() { $('confirm').hidden = true; $('gapconfirm').hidden = true; }

  // ---------- events ----------
  [['f-student', 'student'], ['f-juror', 'juror'], ['f-date', 'date'], ['f-term', 'term'], ['f-general', 'general']].forEach(function (p) {
    $(p[0]).addEventListener('input', function (e) { S[p[1]] = e.target.value; if (S.sent) paint(); persist(); });
  });
  D.parts.forEach(function (p) {
    $('cm-' + p.id).addEventListener('input', function (e) { S.cm[p.id] = e.target.value; if (S.sent) paint(); persist(); });
  });
  D.groups.forEach(function (g) {
    for (var i = 0; i < D.lines; i++) (function (i) {
      $('n-' + g.id + '-' + i).addEventListener('change', function (e) {
        var v = e.target.value;
        S.names[g.id][i] = v;
        say(v && S.names[g.id].filter(function (n) { return n === v; }).length > 1 ? v + g.suffix + ' is on this sheet more than once.' : '');
        paint(); persist();
      });
    })(i);
    $('draw-' + g.id).addEventListener('click', function () {
      var pool = g.pool.slice(), pick = [];
      while (pick.length < D.lines && pool.length) pick.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      S.names[g.id] = pick;
      closePrompts(); fill(); persist();
      say('Drew ' + pick.map(function (n) { return n + g.suffix; }).join(', ') + '.');
    });
  });
  function setMark(key, v) {
    if (v && S.marks[key] !== v) S.marks[key] = v; else delete S.marks[key];
    say(''); closePrompts(); paint(); persist();
  }
  document.querySelectorAll('.sk-pf').forEach(function (grp) {
    var key = grp.getAttribute('data-key');
    grp.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-v]');
      if (b) setMark(key, b.getAttribute('data-v'));
    });
    grp.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var k = e.key.toUpperCase();
      if (k === 'P' || k === 'F') {
        e.preventDefault();
        if (S.marks[key] !== k) setMark(key, k);
        $('m-' + key + '-' + k).focus();
      } else if (e.key === '0' || e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault(); setMark(key, '');
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault(); $('m-' + key + '-' + (e.key === 'ArrowRight' ? 'F' : 'P')).focus();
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
  function lineText(l) {
    var m = word(l.key) || 'not marked';
    if (l.sight) return l.sight.name + ' ' + m;
    var name = S.names[l.group.id][l.i];
    return (l.i + 1) + '. ' + (name ? name + l.group.suffix : 'not recorded') + ' ' + m;
  }
  function summaryText() {
    var r = results(), L = [];
    L.push('SKILLS ASSESSMENT TEST');
    L.push('Student: ' + S.student + '   Faculty member: ' + S.juror + '   Date: ' + dateText() + (S.term ? '   ' + S.term : ''));
    D.parts.forEach(function (p) {
      L.push('');
      L.push(p.name.toUpperCase() + ': ' + (r[p.id] || 'Incomplete') + ' (' + p.rule.charAt(0).toLowerCase() + p.rule.slice(1) + ')');
      if (p.id === 'sight') L.push('  ' + partLines('sight').map(lineText).join('; '));
      else D.groups.filter(function (g) { return g.part === p.id; }).forEach(function (g) {
        L.push('  ' + g.title + ': ' + LINES.filter(function (l) { return l.group === g; }).map(lineText).join('; '));
      });
      if ((S.cm[p.id] || '').trim()) L.push('  Comments: ' + S.cm[p.id].trim());
    });
    L.push('');
    L.push('TEST RESULT: ' + (r.all || 'Incomplete'));
    if (S.general.trim()) { L.push(''); L.push('General comments: ' + S.general.trim()); }
    return L.join('\n');
  }
  $('btn-copy').addEventListener('click', function () {
    var text = summaryText();
    var fail = function () { $('copytext').value = text; $('copybox').hidden = false; $('copytext').focus(); $('copytext').select(); say(''); };
    try {
      navigator.clipboard.writeText(text).then(function () { $('copybox').hidden = true; say('Summary copied. Paste it into an email or document.'); }, fail);
    } catch (e) { fail(); }
  });

  // ---------- PDF writer (the same small writer as the jury sheet) ----------
  var FONTS = null;
  function loadFonts() {
    if (FONTS) return Promise.resolve(FONTS);
    return fetch('assets/jury-fonts.json').then(function (r) { if (!r.ok) throw new Error('fonts'); return r.json(); }).then(function (f) { FONTS = f; return f; });
  }
  function b64bytes(b64) { var s = atob(b64), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  var SUBST = { '♭': 'b', '♯': '#', '♮': '', '♩': 'quarter note', '\t': ' ', ' ': ' ', '‑': '-', '‒': '-', '―': '-', '−': '-' };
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

  var NAVY = [0, 0.176, 0.447], INK = [0.08, 0.10, 0.14], GRAY = [0.33, 0.37, 0.43], RULE = [0.79, 0.82, 0.86], GOLD = [0.898, 0.659, 0.137], WHITE = [1, 1, 1], EDGE = [0.45, 0.47, 0.5];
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
      text('Skills Assessment Test', ML, y + 9, { bold: true, size: 9.5, color: NAVY });
      text((S.student || '') + (S.juror ? '   ·   Faculty member: ' + S.juror : ''), PW - MR, y + 9, { size: 8.5, align: 'right' });
      y += 15; rule(); y += 12;
    }
    function need(h) { if (y + h > PH - BOTTOM) { newPage(); contHead(); } }
    function flow(str, x, maxW, size, lead) {
      wrapText(F.r, str, size, maxW).forEach(function (ln) { need(lead); text(ln, x, y + size * 0.78, { size: size }); y += lead; });
    }
    function bar(title, note, right) {
      rect(ML, y, CW, 18, NAVY);
      var w = text(title, ML + 7, y + 12.4, { bold: true, size: 9.2, track: 0.85, upper: true, color: WHITE });
      if (note) text(note, ML + 7 + w + 10, y + 12.2, { size: 7.6, color: WHITE });
      text(right, PW - MR - 7, y + 12.2, { bold: true, size: 8.6, color: WHITE, align: 'right' });
      y += 18;
    }
    function sub(title, noteText) {
      var w = text(title, ML + 7, y + 11.2, { bold: true, size: 8.4 });
      text(noteText, ML + 7 + w + 8, y + 11.2, { size: 7, color: GRAY });
      y += 16; hline(ML, PW - MR, y);
    }
    /** One line of the sheet: what was asked on the left, the Pass and Fail boxes on the right, the chosen one filled. */
    function line(lead, name, known, mark) {
      var H = 16.5, mid = y + H / 2, bx = PW - MR - 7 - 2 * 38 - 4;
      if (lead) text(lead, ML + 7, mid + 3, { bold: true, size: 8.4, color: GRAY });
      text(name, ML + (lead ? 22 : 7), mid + 3, { bold: known, size: 9, color: known ? INK : GRAY });
      ['P', 'F'].forEach(function (v, i) {
        var x = bx + i * 42, on = mark === v;
        rect(x, mid - 6.2, 38, 12.4, on ? NAVY : WHITE, on ? NAVY : EDGE, 0.6);
        text(WORD[v], x + 19, mid + 2.9, { bold: on, size: 7.8, color: on ? WHITE : [0.35, 0.37, 0.4], align: 'center' });
      });
      y += H; hline(ML, PW - MR, y);
    }
    function comment(part) {
      var cm = (S.cm[part] || '').trim();
      if (cm) { y += 5; need(14); label('Comments', ML + 7, y + 7); flow(cm, ML + 62, CW - 69, 8.8, 11.4); y += 2; }
      y += 10;
    }
    var r = results(), x, show = function (v) { return v || 'Incomplete'; };

    newPage();
    text('Angelo State University · Percussion', ML, y + 6, { bold: true, size: 6.8, track: 1, upper: true, color: NAVY });
    text('Skills Assessment Test', ML, y + 25, { bold: true, size: 16, color: NAVY });
    y += 34;
    text('Required before the Junior Recital (MUAP 3199) or Senior Recital (MUAP 4199). The student prepares everything; the panel selects.', ML, y + 6, { size: 7.2, color: GRAY });
    y += 12; rule(); y += 9;
    x = ML;
    [['Student', S.student, 0.34], ['Date', dateText(), 0.14], ['Semester', S.term, 0.24], ['Faculty member', S.juror, 0.28]].forEach(function (c) {
      var w = CW * c[2];
      label(c[0], x, y + 5);
      text(wrapText(F.b, c[1] || '', 10, w - 8)[0] || '', x, y + 18, { bold: true, size: 10 });
      hline(x, x + w - 8, y + 22.5, RULE, 0.6);
      x += w;
    });
    y += 33;

    D.parts.forEach(function (p) {
      var groups = D.groups.filter(function (g) { return g.part === p.id; });
      var rows = partLines(p.id).length, cmH = (S.cm[p.id] || '').trim() ? 24 : 0;
      need(18 + groups.length * 16 + rows * 16.5 + cmH + 10);
      bar(p.name, p.id === 'scales' ? 'Quarter note = 100, from memory' : (p.id === 'rud' ? 'From memory, eight times in succession without error' : 'Read at sight on each instrument'), show(r[p.id]));
      if (p.id === 'sight') {
        sub('Three readings', '2 of 3 needed to pass');
        partLines('sight').forEach(function (l) { line('', l.sight.name, true, S.marks[l.key]); });
      } else groups.forEach(function (g) {
        sub(g.head, 'All ' + D.lines + ' needed to pass');
        for (var i = 0; i < D.lines; i++) {
          var name = S.names[g.id][i];
          line((i + 1) + '.', name ? name + g.suffix : 'not recorded', !!name, S.marks[g.id + '-' + i]);
        }
      });
      comment(p.id);
    });

    need(72);
    bar('Total', '', '');
    var cw = CW / 4; y += 6;
    D.parts.forEach(function (p, i) { label(p.name, ML + 7 + i * cw, y + 6); text(show(r[p.id]), ML + 7 + i * cw, y + 21, { bold: true, size: 12.5, color: r[p.id] ? INK : GRAY }); });
    label('Test result', ML + 7 + 3 * cw, y + 6);
    text(show(r.all), ML + 7 + 3 * cw, y + 21, { bold: true, size: 12.5, color: r.all ? NAVY : GRAY });
    y += 28;
    wrapText(F.r, 'Scales pass when all 4 major and all 4 harmonic minor keys pass, rudiments when all 4 pass, and sight-reading with 2 of 3. The test is passed when all three parts pass.', 6.9, CW - 14).forEach(function (ln) {
      text(ln, ML + 7, y + 6, { size: 6.9, color: GRAY }); y += 8.6;
    });
    y += 4; hline(ML, PW - MR, y); y += 10;

    if (S.general.trim()) { need(26); label('General comments', ML, y + 6); y += 11; flow(S.general.trim(), ML, CW, 9, 11.8); y += 8; }

    need(40);
    y += 4; x = ML;
    [['Faculty member', S.juror, 0.6], ['Date', dateText(), 0.4]].forEach(function (c) {
      var w = CW * c[2];
      label(c[0], x, y + 5);
      text(c[1] || '', x, y + 22, { bold: true, size: 11 });
      hline(x, x + w - 10, y + 27, EDGE, 0.7);
      x += w;
    });

    pages.forEach(function (p, i) {
      cur = p;
      text('Angelo State University · Percussion Skills Assessment Test', ML, PH - 26, { size: 6.4, color: GRAY });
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
    put(info, ['<< /Title ' + ustr('Skills Assessment Test' + (S.student ? ': ' + S.student : '')) + ' /Subject ' + ustr('Angelo State University Percussion') + ' >>']);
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
    return (st || 'Percussion') + ' - Skills Test' + (ju ? ' - ' + ju : '') + '.pdf';
  }

  $('btn-save').addEventListener('click', function () {
    closePrompts();
    if (!S.student.trim()) { say('Add the student’s name before saving.'); $('f-student').focus(); return; }
    if (!results().marked) { say('Mark at least one line Pass or Fail before saving.'); return; }
    var name = fileName();
    loadFonts().then(function (fonts) {
      var blob = new Blob([buildPdf(fonts)], { type: 'application/pdf' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      say('Saved ' + name);
    }).catch(function () { say('The PDF could not be made. Use Copy summary instead.'); });
  });

  // ---------- skills test records (Google Drive) ----------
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
      connectMsg('Connected. Submitted sheets go to the percussion skills test records.', true);
      return true;
    }, function () {
      $('jc-go').disabled = false; juror.ok = false;
      connectMsg('The records could not be reached. Check the internet connection and try again.');
      return false;
    });
  }
  function submit(force) {
    closePrompts();
    if (!S.student.trim()) { say('Add the student’s name before submitting.'); $('f-student').focus(); return; }
    if (!S.juror.trim()) { say('Add your name in the Faculty member box before submitting.'); $('f-juror').focus(); return; }
    var r = results();
    if (!r.marked) { say('Mark at least one line Pass or Fail before submitting.'); return; }
    if (!juror.ok) { say('Enter the juror code at the top of the page first.'); $('jc-code').focus(); return; }
    if (r.open.length && !force) {
      $('gaptext').textContent = 'Not every line is marked, so ' + r.open.join(', ') + (r.open.length === 1 ? ' is' : ' are') + ' not decided yet. Submit the sheet as it is?';
      $('gapconfirm').hidden = false; $('btn-gap-yes').focus(); say('');
      return;
    }
    var sent = stamp();
    say('Submitting…'); $('btn-submit').disabled = true;
    call({ action: 'skills', code: juror.code, sheet: payload() }).then(function (res) {
      if (res && res.ok) {
        S.sent = { at: res.time || 'just now', stamp: sent };
        persist(); paint();
        say('Submitted for ' + S.student.trim() + ' at ' + S.sent.at + '. Start the next student when you are ready.');
      } else if (res && res.error === 'code') {
        juror.ok = false; connectMsg('The juror code was not accepted. Enter it again.');
        say('The juror code was not accepted. Enter it again at the top of the page, then submit.');
      } else if (res && res.error === 'request') {
        say('The records are not set up for the skills test yet. Save a PDF as a backup and tell Dr. Shuey.');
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
