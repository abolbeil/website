/* Typical Level QA demo (Abolbeil Tools page, EN + AR).
 * A typical plan with a coloured reference overlay on top. Wherever colour
 * shows with nothing under it, that level is missing something. */
(function () {
  var svg = document.getElementById('tqSvg');
  if (!svg) return;
  var $ = function (id) { return document.getElementById(id); };
  var AR = (document.documentElement.lang || '').slice(0, 2) === 'ar';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  var T = AR ? {
    start: 'المنظور: {lv}. اضغط Place reference CAD.',
    placed: 'وُضع المرجع في 3 مناظير. اللون بلا شيء تحته = ناقص في {lv}.',
    cleared: 'أُزيلت كل طبقات QAREF_ من النموذج. لم يبقَ شيء.',
    head: 'وُضع المرجع في 3 مناظير',
    cHead: 'أُزيلت 3 طبقات مرجعية من 3 مناظير',
    view: 'المنظور', res: 'النتيجة', det: 'التفاصيل',
    placedW: 'وُضع', covered: 'مغطّى',
    detP: 'اللون مطبّق، مثبّت',
    detC: 'يشارك المنظور الأساسي مع "{p}"، فالطبقة الموضوعة هناك تغطيه',
    cleanRows: ['حُذف نوع رابط CAD واحد من Manage Links', 'حُذفت الرسومات المؤقتة من القرص', 'أُعيدت ألوان الفئة إلى ما كانت عليه'],
    miss: { '3': ['بُعد واحد'], '4': ['طوق حريق واحد', 'وسم واحد'], '5': ['فرع ماسورة في مكان آخر', 'وسم واحد'] },
    missLead: 'ما يظهر في {lv}: '
  } : {
    start: 'View: {lv}. Press Place reference CAD.',
    placed: 'Overlay placed in 3 views. Colour with nothing under it = missing on {lv}.',
    cleared: 'Every QAREF_ overlay removed from the model. Nothing left behind.',
    head: 'The reference overlay was placed in 3 views',
    cHead: '3 QA reference overlays removed from 3 views',
    view: 'View', res: 'Result', det: 'Detail',
    placedW: 'Placed', covered: 'Covered',
    detP: 'colour set, pinned',
    detC: 'Shares a primary view with "{p}", so the overlay placed there already covers this view',
    cleanRows: ['1 CAD link type removed from Manage Links', 'Temporary drawings deleted from disk', 'Category colour overrides reset'],
    miss: { '3': ['1 dimension'], '4': ['1 fire collar', '1 tag'], '5': ['a pipe branch in another place', '1 tag'] },
    missLead: 'What shows on {lv}: '
  };

  var COLS = { orange: '#e8731a', magenta: '#d03fa8', blue: '#2f7de1' };
  var state = { lv: '4', col: 'orange', on: false };
  var lvName = function (l) { return 'GS_LEVEL ' + l; };

  /* the reference floor (finished) */
  var REF = {
    pipes: [[60, 120, 600, 120], [330, 120, 330, 262], [480, 120, 480, 60]],
    collars: [[250, 120], [330, 180], [480, 92]],
    tags: [[92, 98, 'Ø100 SW'], [342, 232, 'Ø65 SW'], [258, 150, 'FC-1'], [338, 198, 'FC-2'], [494, 84, 'FC-3']],
    dims: [[40, 286, 330, 286, '2900']]
  };
  /* what each typical level is missing or has moved (indices into REF) */
  var LEVELS = {
    '3': { noDim: [0], noCollar: [], noTag: [], shift: 0 },
    '4': { noDim: [], noCollar: [1], noTag: [3], shift: 0 },
    '5': { noDim: [], noCollar: [], noTag: [1], shift: 36 }
  };

  function el(name, attrs, parent) {
    var n = document.createElementNS('http://www.w3.org/2000/svg', name);
    var css = '';
    for (var k in attrs) {
      var v = String(attrs[k]);
      if ((k === 'stroke' || k === 'fill') && v.indexOf('var(') === 0) css += k + ':' + v + ';';
      else n.setAttribute(k, v);
    }
    if (css) n.setAttribute('style', css + (n.getAttribute('style') || ''));
    (parent || svg).appendChild(n);
    return n;
  }
  function txt(x, y, s, attrs, parent) {
    var t = el('text', attrs, parent); t.setAttribute('x', x); t.setAttribute('y', y);
    t.textContent = s; return t;
  }
  function tag(g, x, y, s, stroke, fill) {
    var w = s.length * 6.6 + 10;
    el('rect', { x: x - 5, y: y - 12, width: w, height: 17, rx: 3, fill: 'none', stroke: stroke, 'stroke-width': 1.2 }, g);
    txt(x, y, s, { 'font-size': 11, 'font-weight': 600, style: 'fill:' + fill }, g);
  }
  function dim(g, d, stroke) {
    el('line', { x1: d[0], y1: d[1], x2: d[2], y2: d[3], stroke: stroke, 'stroke-width': 1 }, g);
    [d[0], d[2]].forEach(function (x) {
      el('line', { x1: x - 4, y1: d[1] + 4, x2: x + 4, y2: d[1] - 4, stroke: stroke, 'stroke-width': 1.4 }, g);
      el('line', { x1: x, y1: d[1] - 9, x2: x, y2: d[1] + 5, stroke: stroke, 'stroke-width': 1 }, g);
    });
    txt((d[0] + d[2]) / 2, d[1] - 4, d[4], { 'font-size': 11, 'text-anchor': 'middle', style: 'fill:' + stroke }, g);
  }

  function drawContent(g, lv, ink, isRef) {
    var m = isRef ? { noDim: [], noCollar: [], noTag: [], shift: 0 } : LEVELS[lv];
    REF.pipes.forEach(function (p, i) {
      var dx = (i === 1) ? m.shift : 0;
      el('line', { x1: p[0] + dx, y1: p[1], x2: p[2] + dx, y2: p[3], stroke: ink, 'stroke-width': isRef ? 3 : 6, 'stroke-linecap': 'round' }, g);
    });
    REF.collars.forEach(function (c, i) {
      if (m.noCollar.indexOf(i) >= 0) return;
      var dx = (i === 1) ? m.shift : 0;
      el('circle', { cx: c[0] + dx, cy: c[1], r: 9, fill: isRef ? 'none' : 'var(--card)', stroke: ink, 'stroke-width': 2.2 }, g);
      el('line', { x1: c[0] + dx - 6, y1: c[1] - 6, x2: c[0] + dx + 6, y2: c[1] + 6, stroke: ink, 'stroke-width': 1.6 }, g);
    });
    REF.tags.forEach(function (t, i) {
      if (m.noTag.indexOf(i) >= 0) return;
      var dx = (i === 1 || i === 3) ? m.shift : 0;
      tag(g, t[0] + dx, t[1], t[2], ink, ink);
    });
    REF.dims.forEach(function (d, i) {
      if (m.noDim.indexOf(i) >= 0) return;
      dim(g, isRef || !m.shift ? d : [d[0], d[1] + 18, d[2] + m.shift, d[3] + 18, String(2900 + Math.round(m.shift * 10))], ink);
    });
  }

  /* spots where the overlay shows with nothing under it */
  function gaps(lv) {
    var m = LEVELS[lv], out = [];
    m.noDim.forEach(function (i) { var d = REF.dims[i]; out.push([(d[0] + d[2]) / 2, d[1] - 4]); });
    m.noCollar.forEach(function (i) { out.push(REF.collars[i]); });
    m.noTag.forEach(function (i) { var t = REF.tags[i]; out.push([t[0] + t[2].length * 3.3, t[1] - 4]); });
    if (m.shift) out.push([330, 220]);
    return out;
  }

  function draw() {
    svg.innerHTML = '';
    var defs = el('defs', {});
    var pat = el('pattern', { id: 'tqg', width: 20, height: 20, patternUnits: 'userSpaceOnUse' }, defs);
    el('path', { d: 'M20 0H0V20', fill: 'none', stroke: 'var(--line)', 'stroke-width': .6 }, pat);
    el('rect', { width: 640, height: 320, fill: 'url(#tqg)' });
    /* architecture (linked model), grey */
    var a = el('g', { stroke: '#9aa3ae', 'stroke-width': 4, fill: 'none' });
    el('rect', { x: 40, y: 30, width: 560, height: 240 }, a);
    el('line', { x1: 250, y1: 30, x2: 250, y2: 180 }, a);
    el('line', { x1: 40, y1: 180, x2: 420, y2: 180 }, a);
    el('rect', { x: 430, y: 160, width: 110, height: 80, 'stroke-width': 2.5 }, a);
    txt(485, 205, AR ? 'نواة' : 'Core', { 'font-size': 11, 'text-anchor': 'middle', style: 'fill:#9aa3ae' });
    /* this level's own work */
    drawContent(el('g', {}), state.lv, 'var(--ink)', false);
    /* the overlay */
    var ov = el('g', { id: 'tqOv', opacity: state.on ? 1 : 0, style: reduce ? '' : 'transition:opacity .5s ease' });
    drawContent(ov, state.lv, COLS[state.col], true);
    if (state.on) {
      gaps(state.lv).forEach(function (p) {
        el('circle', { cx: p[0], cy: p[1], r: 20, fill: 'none', stroke: COLS[state.col], 'stroke-width': 2, 'stroke-dasharray': '4 4', class: reduce ? '' : 'pulse' }, ov);
      });
    }
    txt(612, 22, lvName(state.lv), { 'font-size': 12, 'font-weight': 700, 'text-anchor': 'end', style: 'fill:var(--muted)', direction: 'ltr' });
    if (state.on) txt(48, 22, 'QAREF_' + lvName('2').replace(' ', '_'), { 'font-size': 11, 'font-weight': 600, style: 'fill:' + COLS[state.col], direction: 'ltr' });
  }

  function stat(s) { $('tqStat').textContent = s.replace('{lv}', lvName(state.lv)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function report(placed) {
    var r = $('tqRep');
    if (placed) {
      var rows = ['3', '4', '5'].map(function (l) {
        return '<tr><td class="mono" dir="ltr">' + lvName(l) + '</td><td class="okc">' + T.placedW + '</td><td>' + T.detP + '</td></tr>';
      }).join('') + '<tr><td class="mono" dir="ltr">' + lvName('5') + ' - B</td><td>' + T.covered + '</td><td>' +
        esc(T.detC.replace('{p}', lvName('5'))) + '</td></tr>';
      r.innerHTML = '<div class="sum">' + T.head + '</div><div class="muted" style="font-size:13.5px">' +
        T.missLead.replace('{lv}', lvName(state.lv)) + T.miss[state.lv].join(AR ? '، ' : ', ') + '</div>' +
        '<table><thead><tr><th>' + T.view + '</th><th>' + T.res + '</th><th>' + T.det + '</th></tr></thead><tbody>' + rows + '</tbody></table>';
    } else {
      r.innerHTML = '<div class="sum">' + T.cHead + '</div><ul style="margin:0;padding-inline-start:20px">' +
        T.cleanRows.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ul>';
    }
    r.classList.remove('on'); void r.offsetWidth; r.classList.add('on');
  }

  function seg(id, key) {
    var box = $(id);
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      Array.prototype.forEach.call(box.querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', x === b); });
      state[key] = b.dataset.v;
      draw();
      if (state.on) { stat(T.placed); report(true); } else stat(T.start);
    });
  }
  seg('tqLv', 'lv'); seg('tqCol', 'col');
  $('tqRun').addEventListener('click', function () {
    state.on = false; draw();
    state.on = true; draw();
    var ov = $('tqOv'); ov.style.opacity = '0'; void svg.getBoundingClientRect();
    requestAnimationFrame(function () { requestAnimationFrame(function () { ov.style.opacity = '1'; }); });
    stat(T.placed); report(true); $('tqClr').disabled = false;
  });
  $('tqClr').addEventListener('click', function () {
    if (!state.on) return;
    state.on = false; draw(); stat(T.cleared); report(false); $('tqClr').disabled = true;
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
  draw(); stat(T.start);
})();
