/* Indické násobení – výpočet mřížky a generátor (bez DOM, testuje se: node test.js).
   Kresba podle šablon H-MAT: výsledek v rámečcích vlevo i dole.
   Desítky nad úhlopříčku /, jednotky pod ni, součet úhlopříček zprava. */
(function (root) {
  "use strict";

  var SIZES = ["21", "22", "32"];
  var COUNTS = [6, 8, 12];
  var CARRIES = ["0", "1", "m"];
  var TYPES = ["v", "s"]; /* vypočítej, šotek */

  function hashSeed(s) {
    s = String(s);
    var h = 1779033703 ^ s.length, i;
    for (i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    return (h >>> 0) || 1;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rnd) {
    var i, j, t;
    for (i = arr.length - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }
  function pow10(k) { var n = 1, i; for (i = 0; i < k; i++) n *= 10; return n; }
  function digitsOf(n, len) {
    var s = String(n), i, a = [];
    while (s.length < len) s = "0" + s;
    for (i = 0; i < len; i++) a.push(+s.charAt(i));
    return a;
  }
  function fromDigits(d) {
    var n = 0, i;
    for (i = 0; i < d.length; i++) n = n * 10 + d[i];
    return n;
  }
  /* result[0] = jednotky, result[p] = číslice 10^p */
  function fromPlaces(d) {
    var n = 0, i, p = 1;
    for (i = 0; i < d.length; i++) { n += d[i] * p; p *= 10; }
    return n;
  }
  function matchDigits(num, len, given) {
    var d = digitsOf(num, len), i;
    for (i = 0; i < len; i++) if (given[i] != null && given[i] !== d[i]) return false;
    return true;
  }

  /* ----- mřížka ----- */
  function buildGrid(a, b) {
    var top = String(a), right = String(b);
    var n = top.length, m = right.length;
    var topD = digitsOf(a, n), rightD = digitsOf(b, m);
    var cells = [], r, c, p, tens, units;
    for (r = 0; r < m; r++) {
      cells[r] = [];
      for (c = 0; c < n; c++) {
        p = topD[c] * rightD[r];
        tens = Math.floor(p / 10);
        units = p % 10;
        cells[r][c] = { tens: tens, units: units, prod: p };
      }
    }
    var places = n + m;
    var raw = [];
    for (p = 0; p < places; p++) raw[p] = 0;
    for (r = 0; r < m; r++) {
      for (c = 0; c < n; c++) {
        var pu = (m - 1 - r) + (n - 1 - c);
        raw[pu] += cells[r][c].units;
        raw[pu + 1] += cells[r][c].tens;
      }
    }
    var result = [], carryIn = [], hasCarry = false, carry = 0;
    for (p = 0; p < places; p++) {
      carryIn[p] = carry;
      var s = raw[p] + carry;
      result[p] = s % 10;
      carry = Math.floor(s / 10);
      if (s >= 10) hasCarry = true;
    }
    var product = a * b;
    return {
      a: a, b: b, n: n, m: m,
      top: topD, right: rightD,
      cells: cells, raw: raw, result: result, carryIn: carryIn,
      hasCarry: hasCarry, product: product, places: places
    };
  }

  function gridOk(g) {
    if (g.a * g.b !== g.product) return false;
    if (fromPlaces(g.result) !== g.product) return false;
    var r, c;
    for (r = 0; r < g.m; r++) {
      for (c = 0; c < g.n; c++) {
        var p = g.top[c] * g.right[r];
        if (g.cells[r][c].prod !== p) return false;
        if (g.cells[r][c].tens !== Math.floor(p / 10)) return false;
        if (g.cells[r][c].units !== p % 10) return false;
      }
    }
    return true;
  }

  /* Místa výsledku: vlevo místa n+m-1 … n (shora), dole místa n-1 … 0 (zleva). */
  function resultLayout(n, m) {
    var left = [], bottom = [], r, c;
    for (r = 0; r < m; r++) left.push(n + m - 1 - r);
    for (c = 0; c < n; c++) bottom.push(n - 1 - c);
    return { left: left, bottom: bottom };
  }

  function diagonalParts(g, place) {
    var parts = [], r, c, pu;
    for (r = 0; r < g.m; r++) {
      for (c = 0; c < g.n; c++) {
        pu = (g.m - 1 - r) + (g.n - 1 - c);
        if (pu === place) parts.push({ r: r, c: c, part: "units", value: g.cells[r][c].units });
        if (pu + 1 === place) parts.push({ r: r, c: c, part: "tens", value: g.cells[r][c].tens });
      }
    }
    return parts;
  }

  /* ----- Šotek: hrubá síla přes činitele dané délky ----- */
  function emptyGiven(n, m) {
    var top = [], right = [], tens = [], units = [], result = [], i, r, c;
    for (i = 0; i < n; i++) top.push(null);
    for (i = 0; i < m; i++) right.push(null);
    for (r = 0; r < m; r++) {
      tens[r] = []; units[r] = [];
      for (c = 0; c < n; c++) { tens[r][c] = null; units[r][c] = null; }
    }
    for (i = 0; i < n + m; i++) result.push(null);
    return { top: top, right: right, tens: tens, units: units, result: result };
  }

  function givenFromGrid(g) {
    var given = emptyGiven(g.n, g.m), r, c, p;
    for (c = 0; c < g.n; c++) given.top[c] = g.top[c];
    for (r = 0; r < g.m; r++) given.right[r] = g.right[r];
    for (r = 0; r < g.m; r++) {
      for (c = 0; c < g.n; c++) {
        given.tens[r][c] = g.cells[r][c].tens;
        given.units[r][c] = g.cells[r][c].units;
      }
    }
    for (p = 0; p < g.places; p++) given.result[p] = g.result[p];
    return given;
  }

  function cloneGiven(gvn) {
    return {
      top: gvn.top.slice(),
      right: gvn.right.slice(),
      tens: gvn.tens.map(function (row) { return row.slice(); }),
      units: gvn.units.map(function (row) { return row.slice(); }),
      result: gvn.result.slice()
    };
  }

  function matchesGiven(g, gvn) {
    var r, c, p;
    if (!matchDigits(g.a, g.n, gvn.top)) return false;
    if (!matchDigits(g.b, g.m, gvn.right)) return false;
    for (r = 0; r < g.m; r++) {
      for (c = 0; c < g.n; c++) {
        if (gvn.tens[r][c] != null && gvn.tens[r][c] !== g.cells[r][c].tens) return false;
        if (gvn.units[r][c] != null && gvn.units[r][c] !== g.cells[r][c].units) return false;
      }
    }
    for (p = 0; p < g.places; p++) {
      if (gvn.result[p] != null && gvn.result[p] !== g.result[p]) return false;
    }
    return true;
  }

  function findSolutions(gvn, n, m, limit) {
    if (limit == null) limit = 40;
    var sols = [], a, b;
    var aMin = pow10(n - 1), aMax = pow10(n) - 1;
    var bMin = pow10(m - 1), bMax = pow10(m) - 1;
    for (a = aMin; a <= aMax; a++) {
      if (!matchDigits(a, n, gvn.top)) continue;
      for (b = bMin; b <= bMax; b++) {
        if (!matchDigits(b, m, gvn.right)) continue;
        var g = buildGrid(a, b);
        if (matchesGiven(g, gvn)) {
          sols.push(g);
          if (sols.length > limit) return sols;
        }
      }
    }
    return sols;
  }

  function allSlots(n, m) {
    var s = [], r, c, p;
    for (c = 0; c < n; c++) s.push({ kind: "top", c: c });
    for (r = 0; r < m; r++) s.push({ kind: "right", r: r });
    for (r = 0; r < m; r++) {
      for (c = 0; c < n; c++) {
        s.push({ kind: "tens", r: r, c: c });
        s.push({ kind: "units", r: r, c: c });
      }
    }
    for (p = 0; p < n + m; p++) s.push({ kind: "result", p: p });
    return s;
  }

  function setSlot(gvn, slot, val) {
    if (slot.kind === "top") gvn.top[slot.c] = val;
    else if (slot.kind === "right") gvn.right[slot.r] = val;
    else if (slot.kind === "tens") gvn.tens[slot.r][slot.c] = val;
    else if (slot.kind === "units") gvn.units[slot.r][slot.c] = val;
    else gvn.result[slot.p] = val;
  }
  function getSlot(gvn, slot) {
    if (slot.kind === "top") return gvn.top[slot.c];
    if (slot.kind === "right") return gvn.right[slot.r];
    if (slot.kind === "tens") return gvn.tens[slot.r][slot.c];
    if (slot.kind === "units") return gvn.units[slot.r][slot.c];
    return gvn.result[slot.p];
  }

  function countGiven(gvn) {
    var n = 0, i, r, c;
    for (i = 0; i < gvn.top.length; i++) if (gvn.top[i] != null) n++;
    for (i = 0; i < gvn.right.length; i++) if (gvn.right[i] != null) n++;
    for (r = 0; r < gvn.tens.length; r++) {
      for (c = 0; c < gvn.tens[r].length; c++) {
        if (gvn.tens[r][c] != null) n++;
        if (gvn.units[r][c] != null) n++;
      }
    }
    for (i = 0; i < gvn.result.length; i++) if (gvn.result[i] != null) n++;
    return n;
  }

  function hideSlots(g, rnd) {
    var gvn = givenFromGrid(g);
    var slots = shuffle(allSlots(g.n, g.m), rnd);
    var minHide = Math.max(3, Math.floor(slots.length * 0.35));
    var maxHide = Math.max(minHide, Math.floor(slots.length * 0.7));
    var hidden = 0, i, sols, last;
    /* Skrývej, dokud úloha zůstane jednoznačná. */
    for (i = 0; i < slots.length && hidden < maxHide; i++) {
      last = getSlot(gvn, slots[i]);
      setSlot(gvn, slots[i], null);
      sols = findSolutions(gvn, g.n, g.m, 8);
      if (sols.length === 1) {
        hidden++;
      } else {
        setSlot(gvn, slots[i], last);
      }
    }
    /* Když se nepodařilo schovat dost, schováme ještě něco i za cenu více řešení. */
    if (hidden < minHide) {
      for (i = 0; i < slots.length && hidden < minHide; i++) {
        if (getSlot(gvn, slots[i]) == null) continue;
        last = getSlot(gvn, slots[i]);
        setSlot(gvn, slots[i], null);
        sols = findSolutions(gvn, g.n, g.m, 8);
        if (sols.length >= 1 && sols.length <= 8) hidden++;
        else setSlot(gvn, slots[i], last);
      }
    }
    /* Aspoň jedna číslice činitele a aspoň jedna v mřížce nebo výsledku mají chybět. */
    var factorHidden = 0, otherHidden = 0;
    slots.forEach(function (s) {
      if (getSlot(gvn, s) != null) return;
      if (s.kind === "top" || s.kind === "right") factorHidden++;
      else otherHidden++;
    });
    if (factorHidden === 0) {
      for (i = 0; i < slots.length; i++) {
        if (slots[i].kind !== "top" && slots[i].kind !== "right") continue;
        if (getSlot(gvn, slots[i]) == null) continue;
        last = getSlot(gvn, slots[i]);
        setSlot(gvn, slots[i], null);
        sols = findSolutions(gvn, g.n, g.m, 8);
        if (sols.length >= 1 && sols.length <= 8) { factorHidden++; break; }
        setSlot(gvn, slots[i], last);
      }
    }
    sols = findSolutions(gvn, g.n, g.m, 8);
    if (sols.length < 1) {
      gvn = givenFromGrid(g);
      /* nouzově: schovej jen výsledek a jednu číslici činitele */
      for (i = 0; i < g.places; i++) gvn.result[i] = null;
      gvn.top[g.n - 1] = null;
      sols = findSolutions(gvn, g.n, g.m, 8);
    }
    return { given: gvn, solutions: sols };
  }

  function promptText(kind, n) {
    if (kind === "one" || !kind) return "Doplň chybějící číslice.";
    if (kind === "all") return "Najdi všechna řešení.";
    if (n >= 5) return "Najdi všech " + n + " řešení.";
    return "Najdi všechna " + n + " řešení.";
  }

  /* ----- generátor ----- */
  function normalize(o) {
    o = o || {};
    var size = String(o.size || o.v || "");
    if (SIZES.indexOf(size) < 0) size = "21";
    var count = +o.count || +o.n || 8;
    if (COUNTS.indexOf(count) < 0) count = 8;
    var carry = String(o.carry != null ? o.carry : (o.p != null ? o.p : "m"));
    if (CARRIES.indexOf(carry) < 0) carry = "m";
    var typ = String(o.typ || o.t || "v");
    if (TYPES.indexOf(typ) < 0) typ = "v";
    var seed = String(o.seed || o.l || "1");
    if (!/^\d{1,9}$/.test(seed)) seed = "1";
    return {
      size: size,
      cols: +size.charAt(0),
      rows: +size.charAt(1),
      count: count,
      carry: carry,
      typ: typ,
      seed: seed
    };
  }

  function randomFactor(len, rnd) {
    var min = pow10(len - 1), max = pow10(len) - 1;
    return min + Math.floor(rnd() * (max - min + 1));
  }

  function carryOk(g, carry) {
    if (carry === "0") return !g.hasCarry;
    if (carry === "1") return g.hasCarry;
    return true;
  }

  function taskFromGrid(g, typ, given, solutions) {
    var t = {
      a: g.a, b: g.b, n: g.n, m: g.m,
      top: g.top.slice(), right: g.right.slice(),
      cells: g.cells.map(function (row) {
        return row.map(function (c) { return { tens: c.tens, units: c.units, prod: c.prod }; });
      }),
      result: g.result.slice(),
      raw: g.raw.slice(),
      carryIn: g.carryIn.slice(),
      hasCarry: g.hasCarry,
      product: g.product,
      places: g.places,
      typ: typ,
      given: given || null,
      solutions: solutions || [g]
    };
    if (typ === "s") {
      t.solutions = solutions;
      if (solutions.length === 1) { t.prompt = "one"; t.promptText = promptText("one"); }
      else if (solutions.length <= 4) { t.prompt = "all-n"; t.promptText = promptText("all-n", solutions.length); }
      else { t.prompt = "all"; t.promptText = promptText("all"); }
    } else {
      t.prompt = "one";
      t.promptText = "";
      t.given = emptyGiven(g.n, g.m);
      t.given.top = g.top.slice();
      t.given.right = g.right.slice();
      t.solutions = [g];
    }
    return t;
  }

  function sigTask(t) {
    if (t.typ === "s") {
      return "s:" + t.a + "x" + t.b + "#" + t.solutions.map(function (s) { return s.a + "x" + s.b; }).sort().join(",")
        + "#" + JSON.stringify(t.given);
    }
    return "v:" + t.a + "x" + t.b;
  }

  function generate(opts) {
    var cfg = normalize(opts);
    var rnd = mulberry32(hashSeed("indicke|" + cfg.size + "|" + cfg.count + "|" + cfg.carry + "|" + cfg.typ + "|" + cfg.seed));
    var tasks = [], seen = {}, guard = 0, maxGuard = cfg.count * 80 + 200;
    while (tasks.length < cfg.count && guard++ < maxGuard) {
      var a = randomFactor(cfg.cols, rnd);
      var b = randomFactor(cfg.rows, rnd);
      var g = buildGrid(a, b);
      if (!gridOk(g)) continue;
      if (!carryOk(g, cfg.carry)) continue;
      var t;
      if (cfg.typ === "s") {
        var hid = hideSlots(g, rnd);
        if (!hid.solutions || hid.solutions.length < 1) continue;
        t = taskFromGrid(g, "s", hid.given, hid.solutions);
      } else {
        t = taskFromGrid(g, "v");
      }
      var sig = sigTask(t);
      if (seen[sig]) continue;
      seen[sig] = 1;
      tasks.push(t);
    }
    return {
      cfg: cfg,
      tasks: tasks,
      ok: tasks.length === cfg.count,
      message: tasks.length === cfg.count ? "" : "Nepodařilo se sestavit dost různých úloh."
    };
  }

  function formatProduct(n) {
    return String(n);
  }

  function equationText(a, b, product, blank) {
    return a + " \u00b7 " + b + " = " + (blank ? "" : String(product));
  }

  var api = {
    SIZES: SIZES, COUNTS: COUNTS, CARRIES: CARRIES, TYPES: TYPES,
    hashSeed: hashSeed, mulberry32: mulberry32,
    digitsOf: digitsOf, fromDigits: fromDigits,
    buildGrid: buildGrid, gridOk: gridOk, resultLayout: resultLayout,
    diagonalParts: diagonalParts,
    emptyGiven: emptyGiven, givenFromGrid: givenFromGrid, cloneGiven: cloneGiven,
    matchesGiven: matchesGiven, findSolutions: findSolutions,
    allSlots: allSlots, setSlot: setSlot, getSlot: getSlot, countGiven: countGiven,
    hideSlots: hideSlots, promptText: promptText,
    normalize: normalize, generate: generate, carryOk: carryOk,
    fromPlaces: fromPlaces, formatProduct: formatProduct, equationText: equationText,
    taskFromGrid: taskFromGrid, sigTask: sigTask
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Nasob = api;
})(this);
