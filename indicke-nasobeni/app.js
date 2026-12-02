/* Indické násobení – rozhraní, interaktivní mřížka a vykreslení listu. */
(function () {
  "use strict";
  var N = window.Nasob;
  var $ = function (id) { return document.getElementById(id); };
  function gcEvent(path, title) {
    try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: path, title: title, event: true }); } catch (e) {}
  }
  function newSeed() { return String(100000 + Math.floor(Math.random() * 900000)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  var DEF = { size: "21", count: 8, carry: "m", typ: "v", sol: true, mode: "p" };
  function readHash() {
    var q = {}, h = location.hash.replace(/^#/, "");
    h.split("&").forEach(function (kv) { var p = kv.split("="); if (p[0]) q[p[0]] = decodeURIComponent(p[1] || ""); });
    var o = N.normalize({ size: q.v, count: q.n, carry: q.p, typ: q.t, seed: q.l });
    o.sol = q.r !== "0";
    o.mode = q.m === "n" ? "n" : "p";
    if (!q.l) o.seed = newSeed();
    return o;
  }
  function writeHash() {
    var h = "#v=" + S.size + "&n=" + S.count + "&p=" + S.carry + "&t=" + S.typ + "&r=" + (S.sol ? 1 : 0) + "&m=" + S.mode + "&l=" + S.seed;
    if (location.hash !== h) history.replaceState(null, "", h);
  }
  var S = readHash();
  var current = null;
  var play = { i: 0, values: {}, found: [], hint: -1, message: "", sel: null, wrong: {}, hintHi: null };
  var optsOpen = false;

  function typLabel(t) { return t === "s" ? "Šotek" : "Vypočítej"; }
  function carryLabel(c) { return c === "0" ? "bez přechodu" : c === "1" ? "s přechodem" : "mix přechodů"; }
  function optsSum() { return typLabel(S.typ) + ", " + carryLabel(S.carry); }

  function paintSeg(id, val) {
    [].forEach.call($(id).querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.v === String(val))); });
  }
  function paint() {
    paintSeg("size", S.size);
    paintSeg("count", S.count);
    paintSeg("mode", S.mode);
    paintSeg("typ", S.typ);
    paintSeg("carry", S.carry);
    $("seed").value = S.seed;
    $("showSol").setAttribute("aria-checked", String(!!S.sol));
    $("opts-sum").textContent = optsSum();
    $("optsBtn").setAttribute("aria-expanded", String(optsOpen));
    $("optsBody").hidden = !optsOpen;
  }

  function update(patch) {
    Object.keys(patch || {}).forEach(function (k) { S[k] = patch[k]; });
    var sol = S.sol, mode = S.mode;
    S = N.normalize(S); S.sol = sol; S.mode = mode === "n" ? "n" : "p";
    if (patch && (patch.size || patch.count || patch.seed || patch.carry || patch.typ)) resetPlay();
    writeHash();
    paint();
    render();
  }

  function bindSeg(id, key, num) {
    [].forEach.call($(id).querySelectorAll("button"), function (b) {
      b.addEventListener("click", function () { var v = num ? +b.dataset.v : b.dataset.v; var p = {}; p[key] = v; update(p); });
    });
  }
  bindSeg("size", "size");
  bindSeg("count", "count", 1);
  bindSeg("mode", "mode");
  bindSeg("typ", "typ");
  bindSeg("carry", "carry");
  $("seed").addEventListener("input", function () {
    var v = this.value.replace(/\D/g, "").slice(0, 9);
    this.value = v;
    if (v) update({ seed: v });
  });
  $("seed").addEventListener("blur", function () { if (!this.value) this.value = S.seed; });
  $("newSheet").addEventListener("click", function () { update({ seed: newSeed() }); gcEvent("indicke-nasobeni-novy-list", "Indické násobení: nový list"); });
  $("showSol").addEventListener("click", function () { update({ sol: !S.sol }); });
  $("optsBtn").addEventListener("click", function () { optsOpen = !optsOpen; paint(); });
  VelaPDF.bind($("pdf"), function () {
    gcEvent("indicke-nasobeni-pdf", "Indické násobení: stažení PDF");
    return { filename: "indicke-nasobeni-list-" + S.seed + ".pdf", orientation: "portrait", margin: 0 };
  });

  function resetPlay() { play = { i: 0, values: {}, found: [], hint: -1, message: "", sel: null, wrong: {}, hintHi: null }; }

  /* ---------- sloty ---------- */
  function slotTop(c) { return "top-" + c; }
  function slotRight(r) { return "right-" + r; }
  function slotTens(r, c) { return "t-" + r + "-" + c; }
  function slotUnits(r, c) { return "u-" + r + "-" + c; }
  function slotRes(p) { return "res-" + p; }

  function isGiven(task, id) {
    var g = task.given, p;
    if (id.indexOf("top-") === 0) return g.top[+id.slice(4)] != null;
    if (id.indexOf("right-") === 0) return g.right[+id.slice(6)] != null;
    if (id.indexOf("t-") === 0) { p = id.slice(2).split("-"); return g.tens[+p[0]][+p[1]] != null; }
    if (id.indexOf("u-") === 0) { p = id.slice(2).split("-"); return g.units[+p[0]][+p[1]] != null; }
    if (id.indexOf("res-") === 0) return g.result[+id.slice(4)] != null;
    return false;
  }
  function givenVal(task, id) {
    var g = task.given, p;
    if (id.indexOf("top-") === 0) return g.top[+id.slice(4)];
    if (id.indexOf("right-") === 0) return g.right[+id.slice(6)];
    if (id.indexOf("t-") === 0) { p = id.slice(2).split("-"); return g.tens[+p[0]][+p[1]]; }
    if (id.indexOf("u-") === 0) { p = id.slice(2).split("-"); return g.units[+p[0]][+p[1]]; }
    if (id.indexOf("res-") === 0) return g.result[+id.slice(4)];
    return null;
  }
  function solVal(sol, id) {
    var p;
    if (id.indexOf("top-") === 0) return sol.top[+id.slice(4)];
    if (id.indexOf("right-") === 0) return sol.right[+id.slice(6)];
    if (id.indexOf("t-") === 0) { p = id.slice(2).split("-"); return sol.cells[+p[0]][+p[1]].tens; }
    if (id.indexOf("u-") === 0) { p = id.slice(2).split("-"); return sol.cells[+p[0]][+p[1]].units; }
    if (id.indexOf("res-") === 0) return sol.result[+id.slice(4)];
    return null;
  }
  function fillableIds(task) {
    var ids = [], r, c, p;
    for (c = 0; c < task.n; c++) ids.push(slotTop(c));
    for (r = 0; r < task.m; r++) ids.push(slotRight(r));
    for (r = 0; r < task.m; r++) for (c = 0; c < task.n; c++) { ids.push(slotTens(r, c)); ids.push(slotUnits(r, c)); }
    for (p = 0; p < task.places; p++) ids.push(slotRes(p));
    return ids.filter(function (id) { return !isGiven(task, id); });
  }
  function shownVal(task, id, values, sol) {
    if (sol) return solVal(sol, id);
    if (isGiven(task, id)) return givenVal(task, id);
    if (values && values[id] != null && values[id] !== "") return values[id];
    return null;
  }

  function placeName(p) {
    return ["jednotek", "desítek", "stovek", "tisíců", "desetitisíců", "statisíců"][p] || ("místa " + p);
  }

  /* ---------- SVG mřížka (šablony H-MAT: výsledek vlevo i dole) ---------- */
  function svgGrid(task, opts) {
    opts = opts || {};
    var n = task.n, m = task.m, Siz = opts.S || 60;
    var sol = opts.sol || null, values = opts.values || {};
    var sel = opts.sel, wrong = opts.wrong || {}, hi = opts.hintHi || null;
    var interactive = !!opts.interactive;
    var layout = N.resultLayout(n, m);
    var W = (n + 2) * Siz, H = (m + 2) * Siz;
    var sw = opts.sheet ? Math.max(0.35, Siz * 0.028) : Math.max(1.6, Siz * 0.03);
    var fs = Siz * 0.38;
    var fsc = Siz * 0.32;
    var parts = [];
    function cellClass(id) {
      var cl = "in-slot";
      if (isGiven(task, id) && !sol) cl += " is-given";
      if (sel && sel === id) cl += " is-sel";
      if (wrong[id]) cl += " is-wrong";
      if (hi && hi.slots && hi.slots.indexOf(id) >= 0) cl += " is-hint";
      return cl;
    }
    function digit(id) {
      var v = shownVal(task, id, values, sol);
      return v == null || v === "" ? "" : String(v);
    }
    function rect(x, y, id, open) {
      var fill = "none";
      if (isGiven(task, id) && !sol) fill = "rgba(3,114,182,0.10)";
      if (sel === id) fill = "rgba(3,114,182,0.16)";
      if (wrong[id]) fill = "rgba(200,23,74,0.12)";
      if (hi && hi.slots && hi.slots.indexOf(id) >= 0) fill = "rgba(3,114,182,0.16)";
      var extra = interactive && open ? ' data-slot="' + id + '" tabindex="0" role="button" aria-label="pole"' : "";
      parts.push('<rect class="' + cellClass(id) + '" x="' + x + '" y="' + y + '" width="' + Siz + '" height="' + Siz + '" fill="' + fill + '" stroke="#1D1D1F" stroke-width="' + sw + '"' + extra + "/>");
      var d = digit(id);
      if (d !== "") {
        parts.push('<text x="' + (x + Siz / 2) + '" y="' + (y + Siz / 2 + fs * 0.35) + '" text-anchor="middle" font-size="' + fs + '" font-weight="700" fill="#1D1D1F" pointer-events="none">' + d + "</text>");
      }
    }
    function productCell(x, y, r, c) {
      var tid = slotTens(r, c), uid = slotUnits(r, c);
      var hiCell = hi && hi.cells && hi.cells.some(function (k) { return k.r === r && k.c === c; });
      var fillT = "none", fillU = "none";
      if (isGiven(task, tid) && !sol) fillT = "rgba(3,114,182,0.10)";
      if (isGiven(task, uid) && !sol) fillU = "rgba(3,114,182,0.10)";
      if (sel === tid) fillT = "rgba(3,114,182,0.16)";
      if (sel === uid) fillU = "rgba(3,114,182,0.16)";
      if (wrong[tid]) fillT = "rgba(200,23,74,0.12)";
      if (wrong[uid]) fillU = "rgba(200,23,74,0.12)";
      if (hiCell || (hi && hi.slots && hi.slots.indexOf(tid) >= 0)) fillT = "rgba(3,114,182,0.16)";
      if (hiCell || (hi && hi.slots && hi.slots.indexOf(uid) >= 0)) fillU = "rgba(3,114,182,0.16)";
      var x2 = x + Siz, y2 = y + Siz;
      /* horní trojúhelník (desítky), dolní (jednotky), úhlopříčka / */
      var openT = interactive && !isGiven(task, tid) && !sol;
      var openU = interactive && !isGiven(task, uid) && !sol;
      parts.push('<polygon class="' + cellClass(tid) + '" points="' + x + "," + y + " " + x2 + "," + y + " " + x + "," + y2 + '" fill="' + fillT + '" stroke="none"' + (openT ? ' data-slot="' + tid + '"' : "") + "/>");
      parts.push('<polygon class="' + cellClass(uid) + '" points="' + x2 + "," + y + " " + x2 + "," + y2 + " " + x + "," + y2 + '" fill="' + fillU + '" stroke="none"' + (openU ? ' data-slot="' + uid + '"' : "") + "/>");
      parts.push('<rect x="' + x + '" y="' + y + '" width="' + Siz + '" height="' + Siz + '" fill="none" stroke="#1D1D1F" stroke-width="' + sw + '" pointer-events="none"/>');
      parts.push('<line x1="' + x + '" y1="' + y2 + '" x2="' + x2 + '" y2="' + y + '" stroke="#1D1D1F" stroke-width="' + sw + '" pointer-events="none"/>');
      var dt = digit(tid), du = digit(uid);
      if (dt !== "") {
        parts.push('<text x="' + (x + Siz * 0.30) + '" y="' + (y + Siz * 0.38 + fsc * 0.12) + '" text-anchor="middle" font-size="' + fsc + '" font-weight="700" fill="#1D1D1F" pointer-events="none">' + dt + "</text>");
      }
      if (du !== "") {
        parts.push('<text x="' + (x + Siz * 0.70) + '" y="' + (y + Siz * 0.78 + fsc * 0.12) + '" text-anchor="middle" font-size="' + fsc + '" font-weight="700" fill="#1D1D1F" pointer-events="none">' + du + "</text>");
      }
      if (openT) parts.push('<polygon points="' + x + "," + y + " " + x2 + "," + y + " " + x + "," + y2 + '" fill="transparent" data-slot="' + tid + '" tabindex="0" role="button"/>');
      if (openU) parts.push('<polygon points="' + x2 + "," + y + " " + x2 + "," + y2 + " " + x + "," + y2 + '" fill="transparent" data-slot="' + uid + '" tabindex="0" role="button"/>');
    }

    var r, c, x, y;
    /* záhlaví nahoře */
    for (c = 0; c < n; c++) rect(Siz + c * Siz, 0, slotTop(c), interactive && !isGiven(task, slotTop(c)) && !sol);
    /* záhlaví vpravo a buňky a výsledek vlevo */
    for (r = 0; r < m; r++) {
      y = Siz + r * Siz;
      rect(0, y, slotRes(layout.left[r]), interactive && !isGiven(task, slotRes(layout.left[r])) && !sol);
      for (c = 0; c < n; c++) productCell(Siz + c * Siz, y, r, c);
      rect((n + 1) * Siz, y, slotRight(r), interactive && !isGiven(task, slotRight(r)) && !sol);
    }
    /* výsledek dole */
    for (c = 0; c < n; c++) {
      rect(Siz + c * Siz, (m + 1) * Siz, slotRes(layout.bottom[c]), interactive && !isGiven(task, slotRes(layout.bottom[c])) && !sol);
    }

    var label = (task.typ === "s" ? "Mřížka šotek" : "Mřížka ") + (sol ? sol.a : (shownOrQ(task, "a", values, sol))) + " krát " + (sol ? sol.b : shownOrQ(task, "b", values, sol));
    return '<svg class="in-grid" viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(label) + '">'
      + parts.join("") + "</svg>";
  }

  function shownOrQ(task, which, values, sol) {
    if (sol) return sol[which];
    var d = [], i, id, v;
    if (which === "a") {
      for (i = 0; i < task.n; i++) { v = shownVal(task, slotTop(i), values, null); d.push(v == null ? null : +v); }
      if (d.some(function (x) { return x == null; })) return "\u2014";
      return N.fromDigits(d);
    }
    for (i = 0; i < task.m; i++) { v = shownVal(task, slotRight(i), values, null); d.push(v == null ? null : +v); }
    if (d.some(function (x) { return x == null; })) return "\u2014";
    return N.fromDigits(d);
  }

  function equationHtml(task, values, sol, playMode) {
    var a, b, p, blank;
    if (sol) { a = sol.a; b = sol.b; p = sol.product; blank = false; }
    else {
      a = shownOrQ(task, "a", values, null);
      b = shownOrQ(task, "b", values, null);
      var rd = [], i, v, ok = true;
      for (i = 0; i < task.places; i++) {
        v = shownVal(task, slotRes(i), values, null);
        if (v == null || v === "") { ok = false; break; }
        rd[i] = +v;
      }
      blank = !ok;
      p = ok ? N.fromPlaces(rd) : "";
      if (a === "\u2014") a = "\u2026";
      if (b === "\u2014") b = "\u2026";
    }
    var cls = playMode ? "in-eq-play" : "in-eq";
    return '<p class="' + cls + '">' + esc(String(a)) + " \u00b7 " + esc(String(b)) + " = " + (blank ? "\u2014" : esc(String(p))) + "</p>";
  }

  /* ---------- nápověda ---------- */
  function hintSteps(task) {
    var steps = [], r, c, p, i, sol = task.solutions[0];
    if (task.typ === "v") {
      for (r = 0; r < task.m; r++) {
        for (c = 0; c < task.n; c++) {
          steps.push({
            text: "Vynásob " + task.top[c] + " \u00b7 " + task.right[r] + ". Desítky piš nad úhlopříčku, jednotky pod ni.",
            slots: [slotTens(r, c), slotUnits(r, c)],
            cells: [{ r: r, c: c }],
            reveal: [
              { id: slotTens(r, c), val: sol.cells[r][c].tens },
              { id: slotUnits(r, c), val: sol.cells[r][c].units }
            ]
          });
        }
      }
      for (p = 0; p < task.places; p++) {
        var parts = N.diagonalParts(sol, p);
        var bits = parts.map(function (x) { return x.value; });
        if (sol.carryIn[p]) bits.push(sol.carryIn[p]);
        var suma = sol.raw[p] + sol.carryIn[p];
        var expr = bits.length ? bits.join(" + ") + " = " + suma : String(suma);
        var text;
        if (suma >= 10) {
          text = "Sečti úhlopříčku " + placeName(p) + ": " + expr + ". Napiš " + sol.result[p] + " a jedničku přičti k další úhlopříčce.";
        } else if (bits.length <= 1) {
          text = "Na úhlopříčce " + placeName(p) + " je " + sol.result[p] + ". Napiš ho do výsledku.";
        } else {
          text = "Sečti úhlopříčku " + placeName(p) + ": " + expr + ". Napiš " + sol.result[p] + ".";
        }
        var slots = [slotRes(p)];
        parts.forEach(function (x) { slots.push(x.part === "tens" ? slotTens(x.r, x.c) : slotUnits(x.r, x.c)); });
        steps.push({ text: text, slots: slots, places: [p], cells: parts.map(function (x) { return { r: x.r, c: x.c }; }), reveal: [{ id: slotRes(p), val: sol.result[p] }] });
      }
      steps.push({
        text: "Zapiš v řádku: " + sol.a + " \u00b7 " + sol.b + " = " + sol.product + ".",
        slots: [], reveal: []
      });
      return steps;
    }
    /* Šotek: nejdřív obecná rada, pak odhalení po jednom poli. */
    steps.push({
      text: "Začni u buňky, kde znáš součin i jednoho činitele, nebo kde znáš oba činitele.",
      slots: [], reveal: []
    });
    fillableIds(task).forEach(function (id) {
      var val = solVal(sol, id), text = "Doplň chybějící číslici.";
      if (id.indexOf("t-") === 0 || id.indexOf("u-") === 0) {
        var rc = id.slice(2).split("-"); r = +rc[0]; c = +rc[1];
        text = "V této buňce je součin " + sol.top[c] + " \u00b7 " + sol.right[r] + " = " + sol.cells[r][c].prod + ".";
      } else if (id.indexOf("top-") === 0) text = "Chybí číslice horního činitele.";
      else if (id.indexOf("right-") === 0) text = "Chybí číslice pravého činitele.";
      else if (id.indexOf("res-") === 0) text = "Do výsledku patří " + val + ".";
      steps.push({ text: text, slots: [id], reveal: [{ id: id, val: val }] });
    });
    return steps;
  }

  /* ---------- interaktivní režim ---------- */
  function currentTask() { return current && current.tasks[play.i]; }

  function valuesMatchSol(task, values, sol) {
    return fillableIds(task).every(function (id) {
      var v = values[id];
      if (v == null || v === "") return false;
      return +v === +solVal(sol, id);
    });
  }
  function solKey(sol) { return sol.a + "x" + sol.b; }

  function renderPlay() {
    var box = $("play"), pages = $("pages");
    if (S.mode !== "p") { box.hidden = true; pages.hidden = false; return; }
    box.hidden = false; pages.hidden = true;
    var task = currentTask();
    if (!task) { box.innerHTML = '<p class="c-meta">List se nepodařilo sestavit.</p>'; return; }
    var n = current.tasks.length;
    var prompt = task.promptText ? '<p class="in-prompt">' + esc(task.promptText) + "</p>" : "";
    var nav = '<div class="in-nav">'
      + '<button type="button" class="c-btn c-btn--secondary" id="prevT"' + (play.i === 0 ? " disabled" : "") + ">Předchozí</button>"
      + '<span class="in-which">Úloha ' + (play.i + 1) + " z " + n + "</span>"
      + '<button type="button" class="c-btn c-btn--secondary" id="nextT"' + (play.i >= n - 1 ? " disabled" : "") + ">Další</button>"
      + "</div>";
    var pad = "", i;
    for (i = 0; i <= 9; i++) pad += '<button type="button" class="in-pad" data-d="' + i + '">' + i + "</button>";
    pad += '<button type="button" class="in-pad in-pad--clear" data-d="c">Smazat</button>';
    var found = "";
    if (task.solutions.length > 1 && play.found.length) {
      found = '<ul class="in-found">' + play.found.map(function (s) {
        return "<li>" + s.a + " \u00b7 " + s.b + " = " + s.product + "</li>";
      }).join("") + "</ul>";
    }
    box.innerHTML = nav + prompt
      + '<div class="in-board">' + svgGrid(task, { interactive: true, values: play.values, sel: play.sel, wrong: play.wrong, hintHi: play.hintHi, S: 64 })
      + equationHtml(task, play.values, null, true) + "</div>"
      + '<div class="in-padrow" role="group" aria-label="Číslice">' + pad + "</div>"
      + '<div class="in-actions">'
      + '<button type="button" class="c-btn c-btn--primary" id="checkBtn">Zkontrolovat</button>'
      + '<button type="button" class="c-btn c-btn--secondary" id="hintBtn">Nápověda</button>'
      + '<button type="button" class="c-btn c-btn--secondary" id="clearBtn">Vymazat</button>'
      + "</div>"
      + (play.message ? '<p class="in-msg" id="msg">' + esc(play.message) + "</p>" : '<p class="in-msg" id="msg" hidden></p>')
      + found;
    box.querySelectorAll("[data-slot]").forEach(function (el) {
      el.addEventListener("click", function () {
        play.sel = el.getAttribute("data-slot");
        play.message = "";
        play.wrong = {};
        renderPlay();
      });
    });
    box.querySelectorAll(".in-pad").forEach(function (b) {
      b.addEventListener("click", function () { putDigit(b.dataset.d); });
    });
    $("checkBtn").addEventListener("click", onCheck);
    $("hintBtn").addEventListener("click", onHint);
    $("clearBtn").addEventListener("click", function () { play.values = {}; play.message = ""; play.sel = null; play.wrong = {}; play.hintHi = null; play.hint = -1; renderPlay(); });
    $("prevT").addEventListener("click", function () { if (play.i > 0) { play.i--; jumpTask(); } });
    $("nextT").addEventListener("click", function () { if (play.i < current.tasks.length - 1) { play.i++; jumpTask(); } });
  }
  function jumpTask() {
    play.values = {}; play.found = []; play.hint = -1; play.message = ""; play.sel = null; play.wrong = {}; play.hintHi = null;
    renderPlay();
  }
  function putDigit(d) {
    var task = currentTask();
    if (!play.sel) { play.message = "Nejdřív vyber pole v mřížce."; renderPlay(); return; }
    if (isGiven(task, play.sel)) return;
    if (d === "c") delete play.values[play.sel];
    else play.values[play.sel] = +d;
    play.wrong = {};
    play.message = "";
    /* skoč na další prázdné pole */
    var ids = fillableIds(task), nsel = null, j, k;
    k = ids.indexOf(play.sel);
    for (j = 1; j <= ids.length; j++) {
      var id = ids[(k + j) % ids.length];
      if (play.values[id] == null || play.values[id] === "") { nsel = id; break; }
    }
    play.sel = nsel;
    renderPlay();
  }

  function onCheck() {
    var task = currentTask(), ids = fillableIds(task), missing = 0, i;
    play.wrong = {};
    play.hintHi = null;
    for (i = 0; i < ids.length; i++) if (play.values[ids[i]] == null || play.values[ids[i]] === "") missing++;
    if (missing) { play.message = "Ještě nejsou doplněná všechna pole."; renderPlay(); return; }

    if (task.typ === "v") {
      var sol = task.solutions[0], badCell = null, badRes = null;
      for (i = 0; i < ids.length; i++) {
        if (+play.values[ids[i]] !== +solVal(sol, ids[i])) {
          play.wrong[ids[i]] = 1;
          if (ids[i].indexOf("t-") === 0 || ids[i].indexOf("u-") === 0) {
            if (!badCell) { var rc = ids[i].slice(2).split("-"); badCell = { r: +rc[0], c: +rc[1] }; }
          } else if (ids[i].indexOf("res-") === 0 && badRes == null) badRes = +ids[i].slice(4);
        }
      }
      if (badCell) {
        var p = task.top[badCell.c] * task.right[badCell.r];
        play.message = "Součin " + task.top[badCell.c] + " \u00b7 " + task.right[badCell.r] + " je " + p + ". Desítky jsou " + Math.floor(p / 10) + ", jednotky " + (p % 10) + ".";
      } else if (badRes != null) {
        var suma = sol.raw[badRes] + sol.carryIn[badRes];
        if (suma >= 10) {
          play.message = "Úhlopříčka " + placeName(badRes) + " dává " + suma + ". Napiš " + sol.result[badRes] + " a jedničku přičti k další úhlopříčce.";
        } else {
          play.message = "Úhlopříčka " + placeName(badRes) + " dává " + sol.result[badRes] + ".";
        }
      } else {
        play.message = "Správně.";
      }
    } else {
      var hit = null;
      for (i = 0; i < task.solutions.length; i++) {
        if (valuesMatchSol(task, play.values, task.solutions[i])) { hit = task.solutions[i]; break; }
      }
      if (!hit) {
        play.message = "Tato doplnění nedávají správnou mřížku.";
      } else {
        var seen = {};
        play.found.forEach(function (s) { seen[solKey(s)] = 1; });
        if (task.solutions.length === 1) {
          play.message = "Správně.";
          if (!seen[solKey(hit)]) play.found.push(hit);
        } else if (seen[solKey(hit)]) {
          play.message = "Toto řešení už máš. Najdi ještě jiné.";
        } else {
          play.found.push(hit);
          if (play.found.length >= task.solutions.length) play.message = "Správně. Našel jsi všechna řešení.";
          else play.message = "Správně. To je " + play.found.length + ". z " + task.solutions.length + " řešení. Najdi ještě další.";
          play.values = {};
          play.sel = null;
        }
      }
    }
    gcEvent("indicke-nasobeni-kontrola", "Indické násobení: kontrola");
    renderPlay();
  }

  function onHint() {
    var task = currentTask(), steps = hintSteps(task), step, i, needFill;
    if (!steps.length) { play.message = "Nápověda teď není k dispozici."; renderPlay(); return; }
    /* najdi první krok, který ještě není vyplněný */
    var idx = 0;
    for (i = 0; i < steps.length; i++) {
      needFill = (steps[i].reveal || []).some(function (rv) {
        return !isGiven(task, rv.id) && (play.values[rv.id] == null || play.values[rv.id] === "" || +play.values[rv.id] !== +rv.val);
      });
      if (needFill || i === steps.length - 1) { idx = i; break; }
    }
    step = steps[idx];
    play.hintHi = { slots: step.slots || [], cells: step.cells || [], places: step.places || [] };
    if (play.hint === idx) {
      /* druhé stisknutí stejného kroku doplní číslice */
      (step.reveal || []).forEach(function (rv) {
        if (!isGiven(task, rv.id)) play.values[rv.id] = rv.val;
      });
      play.hint = idx + 1;
      play.message = step.text;
    } else {
      play.hint = idx;
      play.message = step.text;
    }
    play.wrong = {};
    renderPlay();
  }

  document.addEventListener("keydown", function (ev) {
    if (S.mode !== "p" || !$("play") || $("play").hidden) return;
    var t = ev.target;
    if (t && (t.id === "seed" || t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
    if (ev.key >= "0" && ev.key <= "9") { ev.preventDefault(); putDigit(ev.key); }
    else if (ev.key === "Backspace" || ev.key === "Delete") { ev.preventDefault(); putDigit("c"); }
  });

  /* ---------- list / PDF ---------- */
  function instruction() {
    if (S.typ === "s") {
      var extra = current && current.tasks.some(function (t) { return t.solutions.length > 1; })
        ? " U úloh s více řešeními najdi všechna."
        : "";
      return "Šotek vymazal některé číslice. Doplň je zpět." + extra;
    }
    return "Vypočítej indickým násobením. Desítky piš nad úhlopříčku, jednotky pod ni. Sečti úhlopříčky zprava.";
  }

  function gridMm(task, cols) {
    var cells = task.n + 2;
    var pageW = 182; /* 210 - 14*2 */
    var gaps = cols === 3 ? 10 : 8;
    var num = 7;
    var colW = (pageW - (cols - 1) * gaps) / cols - num;
    var Smm = Math.max(7, Math.min(12, Math.floor(colW / cells * 10) / 10));
    return Smm;
  }

  function taskBlock(task, opts) {
    opts = opts || {};
    var sol = opts.sol || null;
    var pr = (!sol && task.promptText && task.prompt !== "one") ? '<p class="in-p">' + esc(task.promptText) + "</p>" : "";
    var Smm = opts.Smm || 12;
    var svg = svgGrid(task, { sol: sol, S: Smm, values: {}, sheet: true });
    /* šířka v mm: (n+2)*Smm */
    var w = (task.n + 2) * Smm;
    svg = svg.replace('width="' + w + '"', 'width="' + w + 'mm"').replace('height="' + ((task.m + 2) * Smm) + '"', 'height="' + ((task.m + 2) * Smm) + 'mm"');
    return pr + svg + equationHtml(task, {}, sol, false);
  }

  function pageHtml(sheet, solution, from, to, cols, Smm) {
    var tasks = sheet.tasks.slice(from, to);
    var off = from;
    var body = tasks.map(function (t, j) {
      var n = off + j + 1;
      if (!solution) {
        return '<article class="in-item"><span class="in-numi">' + n + '.</span><div class="in-item__body">'
          + taskBlock(t, { Smm: Smm }) + "</div></article>";
      }
      var sols = t.solutions.map(function (s) {
        return '<div class="in-sol">' + taskBlock(t, { sol: s, Smm: Smm }) + "</div>";
      }).join("");
      var head = t.solutions.length > 1 ? '<p class="in-p">' + t.solutions.length + " řešení</p>" : "";
      return '<article class="in-item"><span class="in-numi">' + n + '.</span><div class="in-item__body in-sols">'
        + head + sols + "</div></article>";
    }).join("");
    var title = "Indické násobení" + (solution ? " \u2013 řešení" : "");
    var sub = solution
      ? (sheet.tasks.some(function (t) { return t.solutions.length > 1; }) ? "Uvádíme všechna řešení." : "Každá úloha má jedno řešení.")
      : instruction();
    var foot = '<div class="in-foot"><span>Indické násobení č. ' + esc(sheet.cfg.seed)
      + (solution ? " \u00b7 řešení" : "") + "</span>"
      + '<span class="a-sheet__brand">' + ((window.VELA_ICONS && window.VELA_ICONS.ui_wave) || "") + "velappky.cz</span></div>";
    return '<div class="a-sheet a-sheet--portrait in-sheet"><div class="in-page">'
      + '<div class="in-head"><span class="in-title">' + title + "</span></div>"
      + '<p class="in-sub">' + esc(sub) + "</p>"
      + '<div class="in-body in-body--' + cols + '">' + body + "</div>" + foot + "</div></div>";
  }

  function packPages(sheet, solution) {
    var n = sheet.tasks.length, cols = 2;
    if (sheet.cfg.size === "21" && n >= 12) cols = 3;
    if (sheet.cfg.size === "32" && n >= 12) cols = 3;
    var Smm = gridMm(sheet.tasks[0], cols);
    var itemH = (sheet.tasks[0].m + 2) * Smm + 8;
    var avail = 232;
    var rowsFit = Math.max(1, Math.floor(avail / itemH));
    var perPage = rowsFit * cols;
    var pages = [], i = 0;
    while (i < n) {
      var weight = 0, j = i, budget = perPage;
      while (j < n) {
        var w = 1;
        if (solution) w = Math.min(sheet.tasks[j].solutions.length, 3);
        if (weight + w > budget && j > i) break;
        weight += w; j++;
      }
      pages.push(pageHtml(sheet, solution, i, j, cols, Smm));
      i = j;
    }
    return pages.join("");
  }

  function render() {
    current = N.generate(S);
    if (play.i >= (current.tasks || []).length) play.i = 0;
    var html = current.ok ? packPages(current, false) + (S.sol ? packPages(current, true) : "") : '<p class="c-meta">' + esc(current.message) + "</p>";
    $("pages").innerHTML = html;
    var nsol = current.ok ? current.tasks.filter(function (t) { return t.solutions.length > 1; }).length : 0;
    $("info").textContent = current.ok
      ? ("List č. " + S.seed + ", " + current.tasks.length + " úloh, " + typLabel(S.typ)
        + ", " + carryLabel(S.carry)
        + (nsol ? ", z toho " + nsol + " s více řešeními" : "")
        + ". Stejné číslo listu dá stejný list.")
      : current.message;
    renderPlay();
    scale();
  }
  function scale() {
    [].forEach.call(document.querySelectorAll(".in-sheet"), function (host) {
      var page = host.firstChild, w = host.clientWidth;
      if (!w || !page) return;
      page.style.transform = "scale(" + (w / page.offsetWidth) + ")";
    });
  }
  window.addEventListener("resize", scale);
  if ("ResizeObserver" in window) new ResizeObserver(scale).observe($("pages"));
  window.addEventListener("hashchange", function () { S = readHash(); resetPlay(); update({}); });

  update({});
  window.NasobApp = { get S() { return S; }, get sheet() { return current; }, get play() { return play; } };
})();
