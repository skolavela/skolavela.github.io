/* Součtové úlohy – rozhraní a vykreslení listu. */
function gcEvent(name, title) {
  try {
    if (window.goatcounter && window.goatcounter.count)
      window.goatcounter.count({ path: name, title: title || name, event: true });
  } catch (e) {}
}

(function () {
  "use strict";
  if (typeof document === "undefined") return;
  var G = window.Souctove;
  var $ = function (id) { return document.getElementById(id); };
  var st = G.parseHash(location.hash);
  var sheet = null;
  var INFO_BASE = "Stejné číslo vygeneruje stejný list.";

  function bindSeg(id, value, onPick) {
    var root = $(id);
    var btns = [].slice.call(root.querySelectorAll("button"));
    function paint(v) {
      btns.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-v") === String(v))); });
    }
    btns.forEach(function (b) {
      b.addEventListener("click", function () { onPick(b.getAttribute("data-v")); });
    });
    paint(value);
    return { paint: paint };
  }

  function sizeButtons() {
    var sizes = st.typ === "rada" ? [5, 6, 7, 8] : [3, 4, 5];
    $("vel").innerHTML = sizes.map(function (n) {
      return '<button type="button" data-v="' + n + '">' + n + "</button>";
    }).join("");
    bindSeg("vel", st.vel, function (v) { change({ vel: +v }); });
  }

  var segs = {};
  var bound = false;
  function sync() {
    if (!bound) {
      segs.typ = bindSeg("typ", st.typ, function (v) {
        var vel = v === "rada" ? (st.typ === "rada" ? st.vel : 6) : (st.typ === "trojuhelnik" ? st.vel : 3);
        change({ typ: v, vel: vel });
      });
      segs.obor = bindSeg("obor", st.obor, function (v) { change({ obor: +v }); });
      segs.obtiznost = bindSeg("obtiznost", st.obtiznost, function (v) { change({ obtiznost: v }); });
      segs.reseni = bindSeg("reseni", st.reseni, function (v) { change({ reseni: v }); });
      segs.pocet = bindSeg("pocet", st.pocet, function (v) { change({ pocet: +v }); });
      bound = true;
    } else {
      segs.typ.paint(st.typ);
      segs.obor.paint(st.obor);
      segs.obtiznost.paint(st.obtiznost);
      segs.reseni.paint(st.reseni);
      segs.pocet.paint(st.pocet);
    }
    sizeButtons();
    $("ukazat").setAttribute("aria-checked", String(!!st.ukazat));
    $("cislo").value = st.cislo;
  }

  function labels(i) { return String.fromCharCode(97 + i) + ")"; }

  function boxHtml(val, given, showSol) {
    var cls = "su-box";
    var txt = "";
    if (given) { cls += " is-given"; txt = val; }
    else if (showSol) { cls += " is-sol"; txt = val; }
    else cls += " is-empty";
    return '<span class="' + cls + '">' + (txt === "" || txt == null ? "" : txt) + "</span>";
  }

  function triangleHtml(values, givenSet, solVals, n, showSol) {
    var h = '<div class="su-tri">', r, i, idx, given, val;
    for (r = n - 1; r >= 0; r--) {
      h += '<div class="su-row">';
      for (i = 0; i < n - r; i++) {
        idx = G.triIndex(n, r, i);
        given = givenSet[idx];
        val = showSol && solVals ? solVals[idx] : values[idx];
        h += boxHtml(val, given, showSol && !given);
      }
      h += "</div>";
    }
    return h + "</div>";
  }
  function radaHtml(values, givenSet, solVals, k, showSol) {
    var h = '<div class="su-rada">', i, given, val;
    for (i = 0; i < k; i++) {
      given = givenSet[i];
      val = showSol && solVals ? solVals[i] : values[i];
      h += boxHtml(val, given, showSol && !given);
    }
    return h + "</div>";
  }

  function taskHtml(task, letter, showSol, showHint) {
    var givenSet = {};
    task.given.forEach(function (i) { givenSet[i] = true; });
    var copies = task.multi ? 3 : 1;
    var figs = "";
    var c;
    for (c = 0; c < copies; c++) {
      var sol = showSol && task.solutions[c] ? task.solutions[c] : task.values;
      figs += task.typ === "trojuhelnik"
        ? triangleHtml(task.values, givenSet, sol, task.size, showSol)
        : radaHtml(task.values, givenSet, sol, task.size, showSol);
    }
    var hint = (showHint && task.multi) ? '<p class="su-hint">Najdi aspoň tři řešení.</p>' : "";
    var more = (showSol && task.multi && (task.solCount > 3 || task.hitCap)) ? '<p class="su-more">a další</p>' : "";
    var wide = G.taskIsWide(task.typ, task.size, copies);
    return '<article class="su-task' + (wide ? ' su-task--wide' : '') + '"><div class="su-lab">' + letter + "</div>"
      + (copies > 1 ? '<div class="su-copies">' + figs + "</div>" : figs)
      + hint + more + "</article>";
  }

  function instruction(typ) {
    return typ === "rada"
      ? "Každé číslo je součtem dvou čísel před ním. Doplň chybějící čísla."
      : "Každé číslo je součtem dvou čísel pod ním. Doplň chybějící čísla.";
  }

  function wave() {
    return (window.VELA_ICONS && window.VELA_ICONS.ui_wave) || "";
  }

  function renderPage(showSol) {
    if (!sheet) return "";
    var cols = G.gridCols(sheet.typ, sheet.size);
    var grid = sheet.tasks.map(function (t, i) {
      var hint = (st.reseni === "vice") || (st.reseni === "mix" && t.multi);
      return taskHtml(t, labels(i), showSol, hint);
    }).join("");
    return '<div class="su-page">'
      + '<p class="su-instr">' + instruction(sheet.typ) + "</p>"
      + '<div class="su-grid cols-' + cols + '">' + grid + "</div>"
      + '<div class="su-foot su-meta">'
      + "<span>Číslo zadání " + st.cislo + "</span>"
      + '<span class="a-sheet__brand">' + wave() + "velappky.cz</span>"
      + "</div></div>";
  }

  function scalePage() {
    var host = $("sheet"), page = host && host.querySelector(".su-page");
    if (!page) return;
    var w = host.clientWidth;
    if (!w) return;
    page.style.transform = "scale(" + (w / (210 * 3.7795275591)) + ")";
    /* 1 mm ≈ 3.7795 px at 96dpi; a-sheet width in px / 210mm in px */
    var mm = w / 210; /* treat preview width as 210 units */
    /* overwrite with simpler mapping: 210 CSS-mm should fill the sheet */
    var actual = page.offsetWidth || 1;
    page.style.transform = "scale(" + (w / actual) + ")";
  }

  function infoText() {
    var parts = ["Číslo zadání " + st.cislo + " – " + INFO_BASE];
    if (sheet && sheet.message) parts.push(sheet.message);
    if (sheet && sheet.count !== st.pocet && sheet.count > 0)
      /* zpráva o počtu už může být v message */
      void 0;
    return parts.join(" ");
  }

  function render() {
    $("sheet").innerHTML = renderPage(!!st.ukazat);
    $("info").textContent = infoText();
    /* ikona vlnky v patičce listu, pokud se vložila až po icons.js */
    var brand = $("sheet").querySelector(".a-sheet__brand");
    if (brand && !brand.querySelector("svg") && window.VELA_ICONS)
      brand.insertAdjacentHTML("afterbegin", wave());
    requestAnimationFrame(scalePage);
  }

  function regenerate() {
    var rnd = G.mulberry32(G.hashSeed(st.cislo));
    sheet = G.generateSheet(st, rnd);
    var cap = sheet.count;
    if (cap < st.pocet && (cap === 6 || cap === 9 || cap === 12)) {
      st.pocet = cap;
      if (segs.pocet) segs.pocet.paint(st.pocet);
    }
    writeHash(false);
    render();
  }

  function writeHash(push) {
    var h = G.formatHash(st);
    if (location.hash === h) return;
    if (push) history.pushState(null, "", h);
    else history.replaceState(null, "", h);
  }

  function change(p, fromHash) {
    var onlySol = p.ukazat != null && Object.keys(p).length === 1;
    Object.assign(st, p);
    st = G.normalizeSettings(st);
    if (!fromHash) writeHash(false);
    if (onlySol) { render(); return; }
    if (p.typ) sizeButtons();
    regenerate();
  }

  function newSheet() {
    var n = Math.floor(Math.random() * 900000) + 100000;
    gcEvent("Součtové úlohy: nový list", "Součtové úlohy: nový list");
    change({ cislo: n });
    $("cislo").value = st.cislo;
  }

  $("ukazat").addEventListener("click", function () {
    change({ ukazat: !st.ukazat });
    this.setAttribute("aria-checked", String(!!st.ukazat));
  });
  $("novy").addEventListener("click", newSheet);
  $("cislo").addEventListener("change", function () {
    var v = this.value.trim() || "1";
    change({ cislo: v });
  });
  $("cislo").addEventListener("keydown", function (e) {
    if (e.key === "Enter") { e.preventDefault(); this.blur(); }
  });

  VelaPDF.bind($("pdf"), function () {
    gcEvent("Součtové úlohy: PDF", "Součtové úlohy: PDF");
    return { filename: "souctove-ulohy-" + st.cislo + ".pdf", orientation: "portrait", margin: 0 };
  });

  window.addEventListener("resize", scalePage);
  window.addEventListener("hashchange", function () {
    st = G.parseHash(location.hash);
    sync();
    regenerate();
  });

  sync();
  if (!location.hash) writeHash(false);
  regenerate();
})();
