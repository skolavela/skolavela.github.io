/* Algebrogramy – rozhraní, interaktivní řešení a vykreslení listu. */
(function () {
  "use strict";
  var A = window.Alge;
  var $ = function (id) { return document.getElementById(id); };
  function gcEvent(path, title) {
    try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: path, title: title, event: true }); } catch (e) {}
  }
  function newSeed() { return String(100000 + Math.floor(Math.random() * 900000)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  var DEF = { diff: "s", count: 8, sol: true, mode: "p", ops: "v" };
  function defaultOps(diff) { return diff === "l" ? "a" : "v"; }
  function readHash() {
    var q = {}, h = location.hash.replace(/^#/, "");
    h.split("&").forEach(function (kv) { var p = kv.split("="); if (p[0]) q[p[0]] = decodeURIComponent(p[1] || ""); });
    var o = { diff: q.o === "l" || q.o === "t" ? q.o : DEF.diff, count: q.n ? +q.n : DEF.count, sol: q.r !== "0", mode: q.m === "n" ? "n" : "p" };
    o.seed = /^\d{1,9}$/.test(q.l || "") ? q.l : newSeed();
    /* p v adrese: a = jen sčítání, v = všechny operace.
       Starý odkaz bez p, ale s číslem listu, drží všechny operace (stejný list jako dřív).
       Nový list bez p bere výchozí podle obtížnosti (lehčí = sčítání). */
    if (q.p === "a" || q.p === "v") o.ops = q.p;
    else o.ops = q.l ? "v" : defaultOps(o.diff);
    var cfg = A.normalize(o);
    cfg.sol = o.sol; cfg.mode = o.mode; cfg.ops = o.ops === "a" ? "a" : "v";
    return cfg;
  }
  function writeHash() {
    var h = "#o=" + S.diff + "&n=" + S.count + "&p=" + S.ops + "&r=" + (S.sol ? 1 : 0) + "&m=" + S.mode + "&l=" + S.seed;
    if (location.hash !== h) history.replaceState(null, "", h);
  }
  var S = readHash();
  var current = null;
  var play = { i: 0, map: {}, found: [], hint: 0, message: "", sel: null };

  function paintSeg(id, val) {
    [].forEach.call($(id).querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.v === String(val))); });
  }
  function paint() {
    paintSeg("diff", S.diff);
    paintSeg("ops", S.ops);
    paintSeg("count", S.count);
    paintSeg("mode", S.mode);
    $("seed").value = S.seed;
    $("showSol").setAttribute("aria-checked", String(!!S.sol));
  }

  function update(patch) {
    Object.keys(patch || {}).forEach(function (k) { S[k] = patch[k]; });
    var sol = S.sol, mode = S.mode, ops = S.ops;
    S = A.normalize(S); S.sol = sol; S.mode = mode === "n" ? "n" : "p"; S.ops = ops === "a" ? "a" : "v";
    if (patch && (patch.diff || patch.count || patch.seed || patch.ops)) resetPlay();
    writeHash();
    paint();
    render();
  }

  function bindSeg(id, key, num) {
    [].forEach.call($(id).querySelectorAll("button"), function (b) {
      b.addEventListener("click", function () { var v = num ? +b.dataset.v : b.dataset.v; var p = {}; p[key] = v; update(p); });
    });
  }
  [].forEach.call($("diff").querySelectorAll("button"), function (b) {
    b.addEventListener("click", function () {
      var v = b.dataset.v;
      update({ diff: v, ops: defaultOps(v) });
    });
  });
  bindSeg("ops", "ops");
  bindSeg("count", "count", 1);
  bindSeg("mode", "mode");
  $("seed").addEventListener("input", function () {
    var v = this.value.replace(/\D/g, "").slice(0, 9);
    this.value = v;
    if (v) update({ seed: v });
  });
  $("seed").addEventListener("blur", function () { if (!this.value) this.value = S.seed; });
  $("newSheet").addEventListener("click", function () { update({ seed: newSeed() }); gcEvent("algebrogramy-novy-list", "Algebrogramy: nový list"); });
  $("showSol").addEventListener("click", function () { update({ sol: !S.sol }); });
  VelaPDF.bind($("pdf"), function () {
    gcEvent("algebrogramy-pdf", "Algebrogramy: stažení PDF");
    /* Stránky listu jsou v DOM i v režimu na obrazovce (jen skryté);
       tisková CSS je v PDF rámu zase ukážou. Režim ani hash neměníme. */
    return { filename: "algebrogramy-list-" + S.seed + ".pdf", orientation: "portrait", margin: 0 };
  });

  function resetPlay() { play = { i: 0, map: {}, found: [], hint: 0, message: "", sel: null }; }

  function taskHtml(task, opts) {
    opts = opts || {};
    var map = opts.map || null;
    if (task.form === "column") {
      var addends = task.addends;
      var rows = addends.map(function (w, i) {
        return '<div class="ag-row' + (i === addends.length - 1 ? " ag-row--last" : "") + '">'
          + '<span class="ag-op">' + (i === addends.length - 1 ? "+" : "") + "</span>"
          + renderNumeral(w, map) + "</div>";
      }).join("");
      return '<div class="ag-col">' + rows
        + '<div class="ag-row ag-row--sum"><span class="ag-op"></span>' + renderNumeral(task.result, map) + "</div></div>";
    }
    return '<div class="ag-expr">' + renderFormula(task.formula, map) + "</div>";
  }

  function renderNumeral(s, map) {
    s = String(s);
    if (!/[A-Z]/.test(s)) return '<span class="ag-plain">' + esc(s) + "</span>";
    return '<span class="ag-word">' + s.split("").map(function (ch) { return renderChar(ch, map); }).join("") + "</span>";
  }
  function renderChar(ch, map) {
    if (/[0-9]/.test(ch)) return '<span class="ag-plain">' + ch + "</span>";
    if (!/[A-Z]/.test(ch)) return '<span class="ag-opch">' + esc(ch) + "</span>";
    var d = map && map[ch] != null ? String(map[ch]) : "";
    return '<span class="ag-cell' + (d !== "" ? " is-set" : "") + '" data-let="' + ch + '">'
      + '<span class="ag-d">' + (d !== "" ? d : ch) + "</span>"
      + (d !== "" ? '<span class="ag-l">' + ch + "</span>" : "") + "</span>";
  }
  function renderFormula(formula, map) {
    return A.tokenize(formula).map(function (t) {
      if (t === "+" || t === "\u2212" || t === "\u00b7" || t === ":" || t === "=" || t === "−" || t === "·")
        return '<span class="ag-opch">' + esc(t) + "</span>";
      return renderNumeral(t, map);
    }).join("");
  }

  /* ---------- interaktivní režim ---------- */
  function currentTask() { return current && current.tasks[play.i]; }

  function usedDigits() {
    var u = {}, k, t = currentTask();
    for (k in play.map) if (Object.prototype.hasOwnProperty.call(play.map, k)) u[play.map[k]] = k;
    return u;
  }

  function foundKeySet() {
    var s = {}, i;
    for (i = 0; i < play.found.length; i++) s[A.solKey(play.found[i])] = 1;
    return s;
  }

  function isCompleteMap(task, map) {
    return task.letters.every(function (L) { return map[L] != null; });
  }

  function matchesSol(task, map) {
    var i, sols = task.solutions;
    for (i = 0; i < sols.length; i++) {
      if (task.letters.every(function (L) { return sols[i][L] === map[L]; })) return sols[i];
    }
    return null;
  }

  function renderPlay() {
    var box = $("play"), pages = $("pages");
    if (S.mode !== "p") { box.hidden = true; pages.hidden = false; return; }
    box.hidden = false; pages.hidden = true;
    var task = currentTask();
    if (!task) { box.innerHTML = '<p class="c-meta">List se nepodařilo sestavit.</p>'; return; }
    var n = current.tasks.length, i, L, used = usedDigits();
    var prompt = task.promptText ? '<p class="ag-prompt">' + esc(task.promptText) + "</p>" : "";
    var keys = task.letters.map(function (L) {
      var on = play.sel === L ? " is-sel" : "", val = play.map[L] != null ? play.map[L] : "";
      return '<button type="button" class="ag-keylet' + on + (val !== "" ? " is-set" : "") + '" data-let="' + L + '">'
        + '<span class="ag-keylet__l">' + L + "</span>"
        + '<span class="ag-keylet__d">' + (val === "" ? "" : val) + "</span></button>";
    }).join("");
    var pad = "";
    for (i = 0; i <= 9; i++) {
      var taken = used[i] && used[i] !== play.sel;
      var lead0 = i === 0 && play.sel && task.leads[play.sel];
      pad += '<button type="button" class="ag-pad" data-d="' + i + '"' + (taken || lead0 ? " disabled" : "") + ">" + i + "</button>";
    }
    var found = "";
    if (task.solutions.length > 1 && play.found.length) {
      found = '<ul class="ag-found">' + play.found.map(function (m) {
        return "<li>" + esc(A.formatMap(m, task.letters)) + "</li>";
      }).join("") + "</ul>";
    }
    var nav = '<div class="ag-nav">'
      + '<button type="button" class="c-btn c-btn--secondary" id="prevT"' + (play.i === 0 ? " disabled" : "") + ">Předchozí</button>"
      + '<span class="ag-which">Úloha ' + (play.i + 1) + " z " + n + "</span>"
      + '<button type="button" class="c-btn c-btn--secondary" id="nextT"' + (play.i >= n - 1 ? " disabled" : "") + ">Další</button>"
      + "</div>";
    box.innerHTML = nav + prompt + '<div class="ag-board">' + taskHtml(task, { map: play.map }) + "</div>"
      + '<div class="ag-legend" role="group" aria-label="Písmena">' + keys + "</div>"
      + '<div class="ag-padrow" role="group" aria-label="Číslice">' + pad + "</div>"
      + '<div class="ag-actions">'
      + '<button type="button" class="c-btn c-btn--primary" id="checkBtn">Zkontrolovat</button>'
      + '<button type="button" class="c-btn c-btn--secondary" id="hintBtn">Nápověda</button>'
      + '<button type="button" class="c-btn c-btn--secondary" id="clearBtn">Vymazat</button>'
      + "</div>"
      + (play.message ? '<p class="ag-msg" id="msg">' + esc(play.message) + "</p>" : '<p class="ag-msg" id="msg" hidden></p>')
      + found;
    box.querySelectorAll(".ag-keylet, .ag-cell").forEach(function (b) {
      b.addEventListener("click", function () { play.sel = b.getAttribute("data-let"); play.message = ""; renderPlay(); });
    });
    box.querySelectorAll(".ag-pad").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!play.sel) { play.message = "Nejdřív vyber písmeno."; renderPlay(); return; }
        play.map[play.sel] = +b.dataset.d;
        play.message = "";
        /* skoč na další prázdné písmeno */
        var t = currentTask(), nsel = null, j;
        for (j = 0; j < t.letters.length; j++) if (play.map[t.letters[j]] == null) { nsel = t.letters[j]; break; }
        play.sel = nsel;
        renderPlay();
      });
    });
    $("checkBtn").addEventListener("click", onCheck);
    $("hintBtn").addEventListener("click", onHint);
    $("clearBtn").addEventListener("click", function () { play.map = {}; play.message = ""; play.sel = currentTask().letters[0]; renderPlay(); });
    $("prevT").addEventListener("click", function () { if (play.i > 0) { play.i--; play.map = {}; play.found = []; play.hint = 0; play.message = ""; play.sel = null; renderPlay(); } });
    $("nextT").addEventListener("click", function () { if (play.i < current.tasks.length - 1) { play.i++; play.map = {}; play.found = []; play.hint = 0; play.message = ""; play.sel = null; renderPlay(); } });
    if (!play.sel) { /* nic */ }
  }

  function onCheck() {
    var task = currentTask();
    if (!isCompleteMap(task, play.map)) { play.message = "Ještě nejsou doplněná všechna písmena."; renderPlay(); return; }
    var hit = matchesSol(task, play.map);
    if (!hit) { play.message = "Tato dosazení nedávají pravdivou rovnost."; renderPlay(); return; }
    var seen = foundKeySet();
    if (task.solutions.length === 1) {
      play.message = "Správně.";
      if (!seen[A.solKey(hit)]) play.found.push(hit);
    } else if (seen[A.solKey(hit)]) {
      play.message = "Toto řešení už máš. Najdi ještě jiné.";
    } else {
      play.found.push(hit);
      if (play.found.length >= task.solutions.length) play.message = "Správně. Našel jsi všechna řešení.";
      else play.message = "Správně. To je " + play.found.length + ". z " + task.solutions.length + " řešení. Najdi ještě další.";
      play.map = {}; play.sel = null;
    }
    gcEvent("algebrogramy-kontrola", "Algebrogramy: kontrola");
    renderPlay();
  }

  function onHint() {
    var task = currentTask(), msg;
    play.hint++;
    if (play.hint === 1) {
      var lead = Object.keys(task.leads || {})[0];
      if (lead) msg = "Písmeno " + lead + " stojí na začátku vícemístného čísla, takže to není 0.";
      else if (task.form === "column" && String(task.result).length > Math.max.apply(null, task.addends.map(function (w) { return w.length; })))
        msg = "Součet má víc cifer než sčítanci, takže začíná jedničkou.";
      else msg = "Dosazuj systematicky od 0 do 9 a ověř každý pokus.";
      play.message = msg;
      renderPlay();
      return;
    }
    var seen = foundKeySet();
    var target = null, i, L;
    for (i = 0; i < task.solutions.length; i++) if (!seen[A.solKey(task.solutions[i])]) { target = task.solutions[i]; break; }
    if (!target) target = task.solutions[0];
    for (i = 0; i < task.letters.length; i++) {
      L = task.letters[i];
      if (play.map[L] == null) { play.map[L] = target[L]; play.sel = null; play.message = "Písmeno " + L + " je " + target[L] + "."; renderPlay(); return; }
    }
    play.message = "Všechna písmena už jsou doplněná. Zkontroluj úlohu.";
    renderPlay();
  }

  /* ---------- list / PDF ---------- */
  function instruction() {
    return "Stejné písmeno znamená stejnou číslici, různá písmena různé. Vícemístné číslo nezačíná nulou.";
  }

  function pageHtml(sheet, solution, from, to) {
    var tasks = sheet.tasks.slice(from, to);
    var off = from, body = tasks.map(function (t, j) {
      var n = off + j + 1;
      if (!solution) {
        return '<article class="ag-item"><span class="ag-numi">' + n + '.</span><div class="ag-item__body">'
          + taskHtml(t, { compact: true })
          + '<p class="ag-p">Najdi všechna řešení.</p>'
          + blanksHtml(t) + "</div></article>";
      }
      var sols = t.solutions.map(function (m) {
        return '<div class="ag-sol">' + taskHtml(t, { map: m, compact: true })
          + '<p class="ag-smap">' + esc(A.formatMap(m, t.letters)) + "</p></div>";
      }).join("");
      return '<article class="ag-item ag-item--sol"><span class="ag-numi">' + n + '.</span><div class="ag-item__body">'
        + (t.solutions.length > 1 ? '<p class="ag-p">' + t.solutions.length + " řešení</p>" : "")
        + sols + "</div></article>";
    }).join("");
    var title = "Algebrogramy" + (solution ? " \u2013 řešení" : "");
    var sub = solution
      ? (sheet.tasks.some(function (t) { return t.solutions.length > 1; })
        ? "Uvádíme všechna řešení."
        : "Každá úloha má jedno řešení.")
      : instruction();
    var foot = '<div class="ag-foot"><span>Algebrogramy č. ' + esc(sheet.cfg.seed)
      + (solution ? " \u00b7 řešení" : "") + "</span>"
      + '<span class="a-sheet__brand">' + ((window.VELA_ICONS && window.VELA_ICONS.ui_wave) || "") + "velappky.cz</span></div>";
    return '<div class="a-sheet a-sheet--portrait ag-sheet"><div class="ag-page">'
      + '<div class="ag-head"><span class="ag-title">' + title + "</span></div>"
      + '<p class="ag-sub">' + esc(sub) + "</p>"
      + '<div class="ag-body' + (solution ? "" : " ag-body--zadani") + '">' + body + "</div>" + foot + "</div></div>";
  }

  /* Na zadání vždy jeden řádek rámečků a pod ním stejné volné místo na další řešení. */
  function blanksHtml(task) {
    var boxes = task.letters.map(function (L) {
      return '<span class="ag-blank"><span class="ag-blank__l">' + L + '</span><span class="ag-blank__d"></span></span>';
    }).join("");
    return '<div class="ag-blanks">' + boxes + '</div><div class="ag-spare" aria-hidden="true"></div>';
  }

  function assignWeight(t) {
    /* Jednotné volné místo pod rámečky + vyšší skládané součty. */
    var w = 1.15;
    if (t.form === "column") w += 0.2 * t.addends.length;
    w += 0.15; /* na zadání má každá úloha stejnou větu */
    return w;
  }

  function packPages(sheet, solution) {
    /* 6–8 krátkých úloh na stranu, skládané součty na straně řešení berou víc místa */
    var pages = [], i = 0, n = sheet.tasks.length;
    while (i < n) {
      var weight = 0, j = i;
      while (j < n) {
        var t = sheet.tasks[j], w;
        if (solution) w = (t.form === "column" ? 1.35 : 1) * (Math.min(t.solutions.length, 3) * 0.7 + 0.3);
        else w = assignWeight(t);
        if (weight + w > (solution ? 18 : 16) && j > i) break;
        weight += w; j++;
      }
      /* Na zadání nenechávat 1–2 úlohy na další straně, když se dají rozdělit rovnoměrněji. */
      var left = n - j;
      if (!solution && left > 0 && left <= 2 && (j - i) >= 6) j = i + Math.ceil((n - i) / 2);
      pages.push(pageHtml(sheet, solution, i, j));
      i = j;
    }
    return pages.join("");
  }

  function render() {
    current = A.generate(S);
    if (play.i >= (current.tasks || []).length) play.i = 0;
    var html = current.ok ? packPages(current, false) + (S.sol ? packPages(current, true) : "") : '<p class="c-meta">' + esc(current.message) + "</p>";
    $("pages").innerHTML = html;
    var nsol = current.ok ? current.tasks.filter(function (t) { return t.solutions.length > 1; }).length : 0;
    $("info").textContent = current.ok
      ? ("List č. " + S.seed + ", " + current.tasks.length + " úloh"
        + (nsol ? ", z toho " + nsol + " s více řešeními" : "")
        + ". Stejné číslo listu dá stejný list.")
      : current.message;
    renderPlay();
    scale();
  }
  function scale() {
    [].forEach.call(document.querySelectorAll(".ag-sheet"), function (host) {
      var page = host.firstChild, w = host.clientWidth;
      if (!w || !page) return;
      page.style.transform = "scale(" + (w / page.offsetWidth) + ")";
    });
  }
  window.addEventListener("resize", scale);
  if ("ResizeObserver" in window) new ResizeObserver(scale).observe($("pages"));
  window.addEventListener("hashchange", function () { S = readHash(); resetPlay(); update({}); });

  update({});
  window.AlgeApp = { get S() { return S; }, get sheet() { return current; }, get play() { return play; } };
})();
