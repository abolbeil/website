/* Safe Sync demo (Abolbeil Tools page, EN + AR): one click, no questions. */
(function () {
  var box = document.getElementById('ssBox');
  if (!box) return;
  var $ = function (id) { return document.getElementById(id); };
  var AR = (document.documentElement.lang || '').slice(0, 2) === 'ar';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, reduce ? 0 : ms); }); };

  var T = AR ? {
    idle: 'اضغط Safe Sync مرة واحدة.',
    rec: 'أُوقف تسجيل الماكرو مؤقتًا',
    ov: 'أُزيلت 3 طبقات فحص (QAREF_)',
    off: 'أُزيل الإطار البنفسجي عن منظورين وحُفظت إعداداتهما المؤقتة',
    sync: 'جارٍ المزامنة مع الملف المركزي…',
    synced: 'تمت المزامنة. التعليق: \u2066"Abolbeil Tools: Link Down / Up, Typical Level QA"\u2069',
    busy: 'الملف المركزي مشغول (شخص آخر يزامن)… الانتظار حتى 3 دقائق',
    busyEnd: 'بقي الملف المركزي مشغولًا 3 دقائق. لم يُرسل شيء. حاول بعد دقيقة.',
    back: 'عاد المنظوران كما تركتهما (الإطار البنفسجي و \u2066Link Down\u2069)',
    recOn: 'يستمر تسجيل الماكرو',
    warn: 'أضفت 4 تحذيرات منذ آخر \u2066Safe Sync\u2069 (\u2066Manage › Warnings\u2069)',
    done: 'انتهى دون أي سؤال.',
    doneBusy: 'لم تتم المزامنة، وعاد كل شيء كما كان.'
  } : {
    idle: 'Press Safe Sync once.',
    rec: 'Macro recording paused',
    ov: 'Removed 3 QA reference overlays (QAREF_)',
    off: 'Purple border off on 2 views, their temporary settings recorded',
    sync: 'Syncing with central…',
    synced: 'Synced. Comment: "Abolbeil Tools: Link Down / Up, Typical Level QA"',
    busy: 'Central is busy (someone else is syncing)… waiting up to 3 minutes',
    busyEnd: 'Central stayed busy for 3 minutes. Nothing was sent. Try again in a minute.',
    back: '2 views back as you left them (purple border and Link Down)',
    recOn: 'Macro recording carries on',
    warn: 'You added 4 warnings since your last Safe Sync (Manage › Warnings)',
    done: 'Done, without a single question.',
    doneBusy: 'Not synced, and everything is back as it was.'
  };

  var list = $('ssList'), stat = $('ssStat'), run = $('ssRun');
  var boxes = ['ssOv', 'ssPu', 'ssRec', 'ssBusy'];
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function line(text, kind) {
    var li = document.createElement('li');
    li.className = kind || 'ok';
    li.innerHTML = '<span aria-hidden="true">' + (kind === 'stop' ? '✕' : kind === 'wait' ? '…' : kind === 'info' ? 'i' : '✓') + '</span> ' + esc(text);
    list.appendChild(li);
    return li;
  }
  function on(id) { var b = $(id); return b && b.checked; }
  function busy(b) { run.disabled = b; boxes.forEach(function (id) { if ($(id)) $(id).disabled = b; }); }

  run.addEventListener('click', async function () {
    busy(true); list.innerHTML = ''; stat.textContent = '';
    var pu = on('ssPu'), rec = on('ssRec'), central = on('ssBusy');
    $('ssViews').classList.toggle('purple', pu);
    await wait(300);
    if (rec) { line(T.rec); await wait(350); }
    if (on('ssOv')) { line(T.ov); await wait(350); }
    if (pu) { $('ssViews').classList.remove('purple'); line(T.off); await wait(450); }
    var w = line(central ? T.busy : T.sync, 'wait');
    await wait(central ? 1500 : 1000);
    w.remove();
    if (central) line(T.busyEnd, 'stop'); else line(T.synced);
    await wait(300);
    if (pu) { $('ssViews').classList.add('purple'); line(T.back); await wait(300); }
    if (rec) { line(T.recOn); await wait(200); }
    if (!central) line(T.warn, 'info');
    stat.textContent = central ? T.doneBusy : T.done;
    busy(false);
  });
  $('ssPu').addEventListener('change', function () { $('ssViews').classList.toggle('purple', $('ssPu').checked); });
  stat.textContent = T.idle;
})();
