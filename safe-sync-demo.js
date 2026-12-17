/* Safe Sync demo (Abolbeil Tools page, EN + AR). Plain DOM, no SVG. */
(function () {
  var box = document.getElementById('ssBox');
  if (!box) return;
  var $ = function (id) { return document.getElementById(id); };
  var AR = (document.documentElement.lang || '').slice(0, 2) === 'ar';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, reduce ? 0 : ms); }); };

  var T = AR ? {
    idle: 'اضغط Safe Sync.',
    removed: 'أُزيلت 3 طبقات مرجعية (QAREF_) قبل المزامنة',
    noOv: 'لا توجد طبقات مرجعية لإزالتها',
    q: 'منظوران ما زال عليهما الإطار البنفسجي (Temporary View Properties):',
    qWhy: 'إن زامنت هكذا، قد يضع Revit قالب منظور آخر عليهما، وستضطر لإصلاحهما يدويًا.',
    put: 'أعِد هذين المنظورين إلى وضعهما الطبيعي، ثم زامن',
    putSub: 'يزيل الإطار البنفسجي. التغييرات المؤقتة عليهما تُلغى، ومنها تبديل Link Down / Link Up.',
    leave: 'زامن واترك الإطار البنفسجي',
    leaveSub: 'تبقى تغييراتك المؤقتة. قد يحتاج المنظوران إلى إصلاح بعد المزامنة.',
    dont: 'لا تزامن',
    back: 'أُعيد منظوران إلى الوضع الطبيعي',
    left: 'تُرك منظوران بالإطار البنفسجي',
    noPurple: 'لا مناظير بالإطار البنفسجي',
    synced: 'تمت المزامنة مع الملف المركزي',
    stopped: 'لم تتم المزامنة. لم يُرسل شيء إلى الملف المركزي.',
    working: 'جارٍ المزامنة مع الملف المركزي…'
  } : {
    idle: 'Press Safe Sync.',
    removed: 'Removed 3 QA reference overlays (QAREF_) before the sync',
    noOv: 'No QA reference overlays to remove',
    q: '2 views still have the purple border (Temporary View Properties):',
    qWhy: "If you sync like this, Revit may put a different view template on these views, and you'd have to fix them by hand.",
    put: 'Put these views back to normal, then sync',
    putSub: 'Removes the purple border. Temporary changes on these views are undone, including a Link Down / Link Up switch.',
    leave: 'Sync and leave the purple border on',
    leaveSub: 'Keeps your temporary changes. The views may need fixing after the sync.',
    dont: "Don't sync",
    back: '2 views put back to normal',
    left: '2 views left with the purple border',
    noPurple: 'No views with the purple border',
    synced: 'Synced with central',
    stopped: 'Not synced. Nothing was sent to central.',
    working: 'Syncing with central…'
  };

  var list = $('ssList'), dlg = $('ssDlg'), stat = $('ssStat'), run = $('ssRun');
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function line(text, kind) {
    var li = document.createElement('li');
    li.className = kind || 'ok';
    li.innerHTML = '<span aria-hidden="true">' + (kind === 'stop' ? '✕' : kind === 'skip' ? '–' : '✓') + '</span> ' + esc(text);
    list.appendChild(li);
  }
  function busy(on) { run.disabled = on; $('ssOv').disabled = on; $('ssPu').disabled = on; }

  function ask() {
    return new Promise(function (resolve) {
      dlg.innerHTML = '<p><b>' + esc(T.q) + '</b><br><span class="mono" dir="ltr">GS_LEVEL 3, GS_LEVEL 7</span></p><p class="muted">' + esc(T.qWhy) + '</p>' +
        '<button type="button" data-c="put"><b>' + esc(T.put) + '</b><small>' + esc(T.putSub) + '</small></button>' +
        '<button type="button" data-c="leave"><b>' + esc(T.leave) + '</b><small>' + esc(T.leaveSub) + '</small></button>' +
        '<button type="button" data-c="dont"><b>' + esc(T.dont) + '</b></button>';
      dlg.hidden = false;
      var first = dlg.querySelector('button'); if (first) first.focus();
      dlg.onclick = function (e) {
        var b = e.target.closest('button'); if (!b) return;
        dlg.hidden = true; dlg.onclick = null; resolve(b.dataset.c);
      };
    });
  }

  run.addEventListener('click', async function () {
    busy(true); list.innerHTML = ''; dlg.hidden = true; stat.textContent = '…';
    await wait(350);
    line($('ssOv').checked ? T.removed : T.noOv, $('ssOv').checked ? 'ok' : 'skip');
    if ($('ssPu').checked) {
      stat.textContent = '';
      var c = await ask();
      if (c === 'dont') { line(T.stopped, 'stop'); stat.textContent = T.stopped; busy(false); return; }
      line(c === 'put' ? T.back : T.left, c === 'put' ? 'ok' : 'skip');
    } else {
      await wait(250); line(T.noPurple, 'skip');
    }
    stat.textContent = T.working; await wait(900);
    line(T.synced, 'ok'); stat.textContent = T.synced + '.';
    busy(false);
  });
  stat.textContent = T.idle;
})();
