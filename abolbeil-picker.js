/* Abolbeil Tools - choose which tools go into the download.
 * Builds the zip in the browser from the latest verified release, using the
 * same rules as the extension's own updater (lib/abolbeil_update.py):
 *   - tools.json in the release lists the optional tools
 *   - a panel whose tools are all left out is removed, and dropped from the
 *     tab layout; a single button left out is removed from its panel layout
 *   - selection.json records the choice, so updates keep it
 * lib, hooks, startup.py and the About panel are always included.
 */
(function (root) {
  'use strict';
  var EXT = 'Abolbeil Tools.extension/';

  function excluded(tools, sel, tab) {
    var chosen = {}, byPanel = {}, order = [], out = { dirs: [], panels: [], items: [] };
    sel.forEach(function (id) { chosen[id] = true; });
    tools.forEach(function (t) {
      if (!byPanel[t.panel]) { byPanel[t.panel] = []; order.push(t.panel); }
      byPanel[t.panel].push(t);
    });
    order.forEach(function (panel) {
      var ts = byPanel[panel];
      if (ts.every(function (t) { return !chosen[t.id]; })) {
        out.dirs.push(tab + '/' + panel + '.panel');
        out.panels.push(panel);
        return;
      }
      ts.forEach(function (t) {
        if (chosen[t.id]) return;
        // a tool owns 'buttons' (list), one 'button', or (neither) its whole panel
        var bs = Array.isArray(t.buttons) ? t.buttons.filter(Boolean) : (t.button ? [t.button] : []);
        bs.forEach(function (b) {
          out.dirs.push(tab + '/' + panel + '.panel/' + b + '.pushbutton');
          out.items.push([panel, b]);
        });
      });
    });
    return out;
  }

  function dropLine(text, item) {
    return text.split('\n').filter(function (l) {
      var t = l.trim();
      return t !== '- ' + item && t !== '- "' + item + '"';
    }).join('\n');
  }

  /* zip: a loaded JSZip; sel: chosen tool ids. Changes the zip in place. */
  async function applySelection(zip, sel) {
    var f = zip.file(EXT + 'tools.json');
    if (!f) throw new Error('tools.json missing from the release');
    var meta = JSON.parse(await f.async('string'));
    var tab = meta.tab || 'Abolbeil.tab';
    var ex = excluded(meta.tools || [], sel, tab);
    var titles = {};                      // pyRevit may list a panel by its title
    for (var q = 0; q < ex.panels.length; q++) {
      var pb = zip.file(EXT + tab + '/' + ex.panels[q] + '.panel/bundle.yaml');
      if (!pb) continue;
      var m = (await pb.async('string')).match(/^title:\s*["']?([^"'\n]+?)["']?\s*$/m);
      if (m) titles[ex.panels[q]] = m[1];
    }
    Object.keys(zip.files).forEach(function (name) {
      ex.dirs.forEach(function (d) {
        var p = EXT + d + '/';
        if (name === p || name.indexOf(p) === 0) zip.remove(name);
      });
    });
    async function edit(path, item) {
      var y = zip.file(path);
      if (y) zip.file(path, dropLine(await y.async('string'), item));
    }
    for (var i = 0; i < ex.panels.length; i++) {
      await edit(EXT + tab + '/bundle.yaml', ex.panels[i]);
      if (titles[ex.panels[i]]) await edit(EXT + tab + '/bundle.yaml', titles[ex.panels[i]]);
    }
    for (var j = 0; j < ex.items.length; j++)
      await edit(EXT + tab + '/' + ex.items[j][0] + '.panel/bundle.yaml', ex.items[j][1]);
    zip.remove(EXT + 'selection.json');
    // 'known' = the tools that exist now, so tools added later are offered once
    var known = (meta.tools || []).map(function (t) { return t.id; });
    sel.forEach(function (id) { if (known.indexOf(id) < 0) known.push(id); });
    known.sort();
    zip.file(EXT + 'selection.json', JSON.stringify({ tools: sel, known: known }, null, 1));
    return ex;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { excluded: excluded, dropLine: dropLine, applySelection: applySelection };
    return;
  }

  // ---------------------------------------------------------------- page UI
  var box = document.getElementById('pick');
  if (!box) return;
  var btn = document.getElementById('pick-dl');
  var msg = document.getElementById('pick-msg');
  var AR = (document.documentElement.lang || '').indexOf('ar') === 0;
  var T = AR ? {
    work: 'جارٍ تجهيز الملف…', none: 'اختر أداة واحدة على الأقل.',
    done: 'تم. نزّلت الإصدار {v} مع الأدوات التي اخترتها.', all: 'تنزيل كل الأدوات…',
    fail: 'تعذّر تجهيز الملف:', sha: 'فشل التحقق من الملف (SHA-256)', lib: 'تعذّر تحميل مكتبة ZIP'
  } : {
    work: 'Preparing your download…', none: 'Tick at least one tool.',
    done: 'Done. Downloaded version {v} with your tools.', all: 'Downloading every tool…',
    fail: 'Could not build the download:', sha: 'download check failed (SHA-256)', lib: 'could not load the zip library'
  };
  function say(t, err) { msg.textContent = t; msg.className = 'pick-msg' + (err ? ' err' : ''); }
  function loadZipLib() {
    if (window.JSZip) return Promise.resolve();
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
      s.onload = res; s.onerror = function () { rej(new Error(T.lib)); };
      document.head.appendChild(s);
    });
  }
  function hex(buf) {
    return Array.prototype.map.call(new Uint8Array(buf), function (b) {
      return ('0' + b.toString(16)).slice(-2);
    }).join('');
  }
  var grid = box.querySelector('.pick-grid');
  var boxes = box.querySelectorAll('input[type=checkbox]');

  // The tool list comes from the same tools.json the extension uses, so a
  // new tool shows up here as soon as it is released. The list written in
  // the page stays as the fallback.
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function render(tools) {
    var was = {};
    Array.prototype.forEach.call(boxes, function (c) { was[c.value] = c.checked; });
    grid.innerHTML = tools.map(function (t) {
      var on = was.hasOwnProperty(t.id) ? was[t.id] : true;
      var about = (AR && t.about_ar) ? t.about_ar : (t.about || '');
      return '<label><input type="checkbox" value="' + esc(t.id) + '"' + (on ? ' checked' : '') +
        '><span><b>' + esc(t.name) + (t.beta ? ' <span class="beta">' + (AR ? 'تجريبي' : 'BETA') +
        '</span>' : '') + '</b><small>' + esc(about) + '</small></span></label>';
    }).join('');
    boxes = box.querySelectorAll('input[type=checkbox]');
  }
  fetch((AR ? '../' : '') + 'abolbeil-tools-list.json?ts=' + Date.now(), { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { if (d && d.tools && d.tools.length) render(d.tools); })
    .catch(function () {});

  btn.addEventListener('click', async function () {
    var sel = Array.prototype.filter.call(boxes, function (c) { return c.checked; })
      .map(function (c) { return c.value; });
    if (!sel.length) { say(T.none, true); return; }
    var siteRoot = AR ? '../' : '';
    if (sel.length === boxes.length) {          // everything: the normal download
      say(T.all);
      var a0 = document.createElement('a');
      a0.href = siteRoot + 'Abolbeil-Tools.extension.zip'; a0.download = '';
      document.body.appendChild(a0); a0.click(); a0.remove();
      return;
    }
    btn.disabled = true; say(T.work);
    try {
      await loadZipLib();
      var info = await (await fetch(siteRoot + 'abolbeil-tools-version.json?ts=' + Date.now(),
                                    { cache: 'no-store' })).json();
      var r = await fetch(new URL(info.zip).pathname + '?v=' + info.version);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var buf = await r.arrayBuffer();
      if (window.crypto && crypto.subtle) {
        var h = hex(await crypto.subtle.digest('SHA-256', buf));
        if (h !== String(info.sha256).toLowerCase()) throw new Error(T.sha);
      }
      var zip = await window.JSZip.loadAsync(buf);
      await applySelection(zip, sel);
      var blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'Abolbeil-Tools.extension.zip';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      say(T.done.replace('{v}', info.version));
    } catch (e) {
      say(T.fail + ' ' + (e && e.message ? e.message : e), true);
    } finally {
      btn.disabled = false;
    }
  });
})(this);
