/* Algebrogramy – řešič a generátor (bez DOM, testuje se: node test.js).
   Pravidla podle Hejného metody (H-MAT): stejné písmeno = stejná číslice,
   různá písmena = různé číslice, vícemístné číslo nezačíná nulou.
   Vyřešit algebrogram znamená najít všechna řešení. */
(function (root) {
  "use strict";

  var DIFFS = ["l", "s", "t"];
  var COUNTS = [6, 8, 12];
  var LETTERS_ABC = "ABCDEFGHKL"; /* Hejný používá A, B, C, … K, L; bez diakritiky */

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
  function clone(m) {
    var o = {}, k;
    for (k in m) if (Object.prototype.hasOwnProperty.call(m, k)) o[k] = m[k];
    return o;
  }
  function keysOf(m) { var k, a = []; for (k in m) if (Object.prototype.hasOwnProperty.call(m, k)) a.push(k); return a; }

  function isDigit(ch) { return ch >= "0" && ch <= "9"; }
  function isLetter(ch) { return ch >= "A" && ch <= "Z"; }

  /* Číselný zápis z písmen a číslic. NaN = zakázaná úvodní nula. null = chybí dosazení. */
  function numeralValue(s, map) {
    var i, ch, d, v = 0;
    if (!s.length) return NaN;
    for (i = 0; i < s.length; i++) {
      ch = s.charAt(i);
      if (isDigit(ch)) d = ch.charCodeAt(0) - 48;
      else {
        if (!map || map[ch] == null) return null;
        d = map[ch];
      }
      if (i === 0 && d === 0 && s.length > 1) return NaN;
      v = v * 10 + d;
    }
    return v;
  }

  function lettersOf() {
    var seen = {}, out = [], i, j, s, ch;
    for (i = 0; i < arguments.length; i++) {
      s = String(arguments[i] == null ? "" : arguments[i]);
      for (j = 0; j < s.length; j++) {
        ch = s.charAt(j);
        if (isLetter(ch) && !seen[ch]) { seen[ch] = 1; out.push(ch); }
      }
    }
    return out;
  }

  function leadsOf() {
    var leads = {}, i, s;
    for (i = 0; i < arguments.length; i++) {
      s = String(arguments[i] == null ? "" : arguments[i]);
      if (s.length > 1 && isLetter(s.charAt(0))) leads[s.charAt(0)] = 1;
    }
    return leads;
  }

  /* Tokenizace vzorce "AA = 30 + A" nebo "A · A = B". */
  function tokenize(formula) {
    var s = String(formula).replace(/\s+/g, ""), out = [], i = 0, ch, tok;
    while (i < s.length) {
      ch = s.charAt(i);
      if (ch === "*" || ch === "\u00b7") { out.push("\u00b7"); i++; continue; }
      if (ch === "-" || ch === "\u2212") { out.push("\u2212"); i++; continue; }
      if (ch === "+" || ch === ":" || ch === "/" || ch === "=") { out.push(ch === "/" ? ":" : ch); i++; continue; }
      if (isLetter(ch) || isDigit(ch)) {
        tok = "";
        while (i < s.length && (isLetter(s.charAt(i)) || isDigit(s.charAt(i)))) { tok += s.charAt(i); i++; }
        out.push(tok);
        continue;
      }
      i++;
    }
    return out;
  }

  function numeralsIn(tokens) {
    return tokens.filter(function (t) { return t.length >= 1 && (isLetter(t.charAt(0)) || isDigit(t.charAt(0))); });
  }

  function prec(op) { return (op === "\u00b7" || op === ":") ? 2 : 1; }
  function applyOp(op, a, b) {
    if (a == null || b == null) return null;
    if (a !== a || b !== b) return NaN;
    if (op === "+") return a + b;
    if (op === "\u2212") return a - b;
    if (op === "\u00b7") return a * b;
    if (op === ":") return b !== 0 && a % b === 0 ? a / b : NaN;
    return NaN;
  }

  function evalTokens(tokens, map) {
    var vals = [], ops = [], i, t, v;
    function reduce(p) {
      while (ops.length && prec(ops[ops.length - 1]) >= p) {
        var op = ops.pop(), b = vals.pop(), a = vals.pop();
        vals.push(applyOp(op, a, b));
      }
    }
    for (i = 0; i < tokens.length; i++) {
      t = tokens[i];
      if (t === "+" || t === "\u2212" || t === "\u00b7" || t === ":") { reduce(prec(t)); ops.push(t); }
      else {
        v = numeralValue(t, map);
        if (v == null) return null;
        vals.push(v);
      }
    }
    reduce(0);
    return vals.length === 1 ? vals[0] : NaN;
  }

  function parseFormula(formula) {
    var tok = tokenize(formula), eq = tok.indexOf("=");
    if (eq < 0) return null;
    var left = tok.slice(0, eq), right = tok.slice(eq + 1);
    var nums = numeralsIn(left).concat(numeralsIn(right));
    return {
      formula: formula,
      left: left,
      right: right,
      numerals: nums,
      letters: lettersOf.apply(null, nums),
      leads: leadsOf.apply(null, nums)
    };
  }

  function holds(parsed, map) {
    var L = evalTokens(parsed.left, map), R = evalTokens(parsed.right, map);
    if (L == null || R == null) return false;
    if (L !== L || R !== R) return false;
    return L === R;
  }

  function allZero(map) {
    var k;
    for (k in map) if (Object.prototype.hasOwnProperty.call(map, k) && map[k] !== 0) return false;
    return true;
  }

  /* Hrubá síla přes všechna dosazení. limit = max. počet řešení, která chceme uložit (s rezervou). */
  function solveAssignment(letters, leads, ok, limit) {
    if (limit == null) limit = 40;
    var sols = [], used = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], map = {};
    function rec(i) {
      if (sols.length >= limit) return;
      if (i === letters.length) {
        if (!allZero(map) && ok(map)) sols.push(clone(map));
        return;
      }
      var L = letters[i], d;
      for (d = 0; d < 10; d++) {
        if (used[d]) continue;
        if (d === 0 && leads[L]) continue;
        used[d] = 1; map[L] = d;
        rec(i + 1);
        used[d] = 0; delete map[L];
      }
    }
    rec(0);
    return sols;
  }

  function solveFormula(formula, limit) {
    var p = parseFormula(formula);
    if (!p || !p.letters.length || p.letters.length > 10) return { parsed: p, solutions: [] };
    var sols = solveAssignment(p.letters, p.leads, function (m) { return holds(p, m); }, limit || 40);
    return { parsed: p, solutions: sols };
  }

  /* Sloupcové sčítání (i skládané): addends[] = výsledek (číslo nebo písmena). */
  function solveAddition(addends, result, limit) {
    if (limit == null) limit = 40;
    var nums = addends.concat(result == null ? [] : [String(result)]);
    var letters = lettersOf.apply(null, nums);
    var leads = leadsOf.apply(null, addends.concat(result != null && /[A-Z]/.test(String(result)) ? [String(result)] : []));
    /* výsledek zapsaný číslicemi: úvodní nula zakázaná, písmena z něj žádná */
    var resStr = result == null ? null : String(result);
    var resIsDigits = resStr != null && /^[0-9]+$/.test(resStr);
    function sumOf(map) {
      var s = 0, i, v;
      for (i = 0; i < addends.length; i++) {
        v = numeralValue(addends[i], map);
        if (v == null || v !== v) return NaN;
        s += v;
      }
      return s;
    }
    var sols;
    if (resIsDigits) {
      var want = +resStr;
      if (String(want) !== resStr && !(want === 0 && resStr === "0")) {
        /* úvodní nuly ve výsledku */
        if (/^0/.test(resStr) && resStr.length > 1) return [];
      }
      sols = solveAssignment(letters, leads, function (m) { return sumOf(m) === want; }, limit);
    } else if (resStr != null) {
      sols = solveAssignment(letters, leads, function (m) {
        var s = sumOf(m), r = numeralValue(resStr, m);
        return s === s && r === r && s === r;
      }, limit);
    } else {
      /* všechna dosazení; volající si je seskupí podle součtu */
      sols = solveAssignment(letters, leads, function (m) { return sumOf(m) === sumOf(m); }, limit);
    }
    return sols;
  }

  function mapEq(a, b) {
    var k;
    if (keysOf(a).length !== keysOf(b).length) return false;
    for (k in a) if (Object.prototype.hasOwnProperty.call(a, k) && a[k] !== b[k]) return false;
    return true;
  }
  function solKey(m) {
    return keysOf(m).sort().map(function (k) { return k + "=" + m[k]; }).join(",");
  }
  function sameSolSet(a, b) {
    if (a.length !== b.length) return false;
    var sa = a.map(solKey).sort().join(";"), sb = b.map(solKey).sort().join(";");
    return sa === sb;
  }

  function applyMapToNumeral(s, map) {
    return String(s).replace(/[A-Z]/g, function (ch) { return String(map[ch]); });
  }

  function formatMap(m, letters) {
    return (letters || keysOf(m).sort()).map(function (k) { return k + " = " + m[k]; }).join(", ");
  }

  function formulaWithMap(formula, map) {
    return String(formula).replace(/[A-Z]/g, function (ch) { return map[ch] == null ? ch : String(map[ch]); });
  }

  /* ---------- banka slov a vzorů ---------- */
  var WORD_SUMS = [
    { a: "BOB", b: "BOK", c: "OKO" },
    { a: "BOB", b: "BOK", c: "OKNO" },
    { a: "RAD", b: "MAMA", c: "RADA" },
    { a: "RAD", b: "TATA", c: "RADA" },
    { a: "BOB", b: "OKO", c: "KLUK" },
    { a: "BOB", b: "OKO", c: "KOSA" },
    { a: "BOB", b: "OKO", c: "KOZA" },
    { a: "DUHA", b: "RADA", c: "HRAD" },
    { a: "HAD", b: "RAD", c: "HORA" },
    { a: "LAMA", b: "MAMA", c: "VLAS" },
    { a: "LED", b: "RAD", c: "RADA" },
    { a: "LIS", b: "LIST", c: "TATA" },
    { a: "LIS", b: "TATA", c: "LIST" },
    { a: "LUK", b: "KLUK", c: "MAMA" },
    { a: "LUK", b: "KLUK", c: "TATA" },
    { a: "MED", b: "DEN", c: "MAMA" },
    { a: "MED", b: "LED", c: "LAMA" },
    { a: "MED", b: "RAD", c: "RADA" },
    { a: "NOS", b: "BOB", c: "OKNO" },
    { a: "NOS", b: "OSA", c: "OKNO" },
    { a: "OKO", b: "POT", c: "PATA" },
    { a: "PES", b: "LES", c: "POLE" },
    { a: "RAD", b: "HRAD", c: "MAMA" },
    { a: "RAD", b: "HRAD", c: "TATA" },
    { a: "ROK", b: "BOB", c: "OKNO" },
    { a: "ROK", b: "RAK", c: "KOSA" },
    { a: "ROK", b: "RAK", c: "KOZA" },
    { a: "TUK", b: "KUS", c: "TATA" },
    { a: "AUTO", b: "TATA", c: "LAMA" },
    { a: "AUTO", b: "TATA", c: "RADA" },
    { a: "BOK", b: "POT", c: "PATA" },
    { a: "GOL", b: "POT", c: "PATA" },
    { a: "KLUK", b: "OBLAK", c: "LOUKA" },
    { a: "KOSA", b: "SLON", c: "OKNO" },
    { a: "LAMA", b: "MAMA", c: "AUTO" },
    { a: "LAMA", b: "MAMA", c: "CHLAP" },
    { a: "LAMA", b: "MAMA", c: "OBLAK" },
    { a: "LAMA", b: "MAMA", c: "POLE" },
    { a: "LOS", b: "POT", c: "PATA" },
    { a: "MAMA", b: "MOST", c: "STROM" },
    { a: "MAMA", b: "RADA", c: "PARK" },
    { a: "MAMA", b: "ROSA", c: "STROM" },
    { a: "MOST", b: "ROSA", c: "STROM" },
    { a: "NOS", b: "POT", c: "PATA" },
    { a: "PES", b: "PAS", c: "LAMA" },
    { a: "PES", b: "PAS", c: "RADA" },
    { a: "POT", b: "BOJ", c: "PATA" },
    { a: "POT", b: "LOV", c: "PATA" },
    { a: "PRAHA", b: "HRACH", c: "CHLAP" },
    { a: "ROK", b: "POT", c: "PATA" },
    { a: "ROK", b: "RAK", c: "LAMA" },
    { a: "ROK", b: "RAK", c: "PATA" },
    { a: "SOVA", b: "MAMA", c: "DOMOV" },
    { a: "TATA", b: "PATA", c: "LIST" },
    { a: "TATA", b: "PATA", c: "MOST" },
    { a: "TATA", b: "RADA", c: "PARK" },
    { a: "VODA", b: "TATA", c: "DOMOV" },
    { a: "VODA", b: "VLAS", c: "SLOVO" }
  ];

  var COMPOSED_SUMS = [
    { addends: ["AUTO", "UTO", "TO", "O"], result: "1490", n: 1 },
    { addends: ["AUTO", "UTO", "TO", "O"], result: "1660", n: 2 },
    { addends: ["BOB", "OB", "B"], result: "143", n: 1 },
    { addends: ["BOJ", "OJ", "J"], result: "140", n: 1 },
    { addends: ["BOJ", "OJ", "J"], result: "220", n: 2 },
    { addends: ["BOK", "OK", "K"], result: "140", n: 1 },
    { addends: ["BOK", "OK", "K"], result: "220", n: 2 },
    { addends: ["BRATR", "RATR", "ATR", "TR", "R"], result: "15070", n: 1 },
    { addends: ["BRATR", "RATR", "ATR", "TR", "R"], result: "26515", n: 2 },
    { addends: ["BUK", "UK", "K"], result: "140", n: 1 },
    { addends: ["BUK", "UK", "K"], result: "220", n: 2 },
    { addends: ["CHLAP", "HLAP", "LAP", "AP", "P"], result: "15060", n: 1 },
    { addends: ["CHLAP", "HLAP", "LAP", "AP", "P"], result: "15100", n: 2 },
    { addends: ["DEN", "EN", "N"], result: "140", n: 1 },
    { addends: ["DEN", "EN", "N"], result: "220", n: 2 },
    { addends: ["DOMOV", "OMOV", "MOV", "OV", "V"], result: "14980", n: 1 },
    { addends: ["DOMOV", "OMOV", "MOV", "OV", "V"], result: "22940", n: 2 },
    { addends: ["DUB", "UB", "B"], result: "140", n: 1 },
    { addends: ["DUB", "UB", "B"], result: "220", n: 2 },
    { addends: ["DUHA", "UHA", "HA", "A"], result: "1490", n: 1 },
    { addends: ["DUHA", "UHA", "HA", "A"], result: "1660", n: 2 },
    { addends: ["GOL", "OL", "L"], result: "140", n: 1 },
    { addends: ["GOL", "OL", "L"], result: "220", n: 2 },
    { addends: ["HAD", "AD", "D"], result: "140", n: 1 },
    { addends: ["HAD", "AD", "D"], result: "220", n: 2 },
    { addends: ["HOLKA", "OLKA", "LKA", "KA", "A"], result: "15060", n: 1 },
    { addends: ["HOLKA", "OLKA", "LKA", "KA", "A"], result: "15100", n: 2 },
    { addends: ["HOLUB", "OLUB", "LUB", "UB", "B"], result: "15060", n: 1 },
    { addends: ["HOLUB", "OLUB", "LUB", "UB", "B"], result: "15100", n: 2 },
    { addends: ["HORA", "ORA", "RA", "A"], result: "1490", n: 1 },
    { addends: ["HORA", "ORA", "RA", "A"], result: "1660", n: 2 },
    { addends: ["HRA", "RA", "A"], result: "140", n: 1 },
    { addends: ["HRA", "RA", "A"], result: "220", n: 2 },
    { addends: ["HRACH", "RACH", "ACH", "CH", "H"], result: "15065", n: 1 },
    { addends: ["HRACH", "RACH", "ACH", "CH", "H"], result: "16765", n: 2 },
    { addends: ["HRAD", "RAD", "AD", "D"], result: "1490", n: 1 },
    { addends: ["HRAD", "RAD", "AD", "D"], result: "1660", n: 2 },
    { addends: ["HUSA", "USA", "SA", "A"], result: "1490", n: 1 },
    { addends: ["HUSA", "USA", "SA", "A"], result: "1660", n: 2 },
    { addends: ["JELEN", "ELEN", "LEN", "EN", "N"], result: "14980", n: 1 },
    { addends: ["JELEN", "ELEN", "LEN", "EN", "N"], result: "22940", n: 2 },
    { addends: ["KLUK", "LUK", "UK", "K"], result: "1494", n: 1 },
    { addends: ["KOSA", "OSA", "SA", "A"], result: "1490", n: 1 },
    { addends: ["KOSA", "OSA", "SA", "A"], result: "1660", n: 2 },
    { addends: ["KOZA", "OZA", "ZA", "A"], result: "1490", n: 1 },
    { addends: ["KOZA", "OZA", "ZA", "A"], result: "1660", n: 2 },
    { addends: ["KUNA", "UNA", "NA", "A"], result: "1490", n: 1 },
    { addends: ["KUNA", "UNA", "NA", "A"], result: "1660", n: 2 },
    { addends: ["KUS", "US", "S"], result: "140", n: 1 },
    { addends: ["KUS", "US", "S"], result: "220", n: 2 },
    { addends: ["LAMA", "AMA", "MA", "A"], result: "1498", n: 1 },
    { addends: ["LED", "ED", "D"], result: "140", n: 1 },
    { addends: ["LED", "ED", "D"], result: "220", n: 2 },
    { addends: ["LES", "ES", "S"], result: "140", n: 1 },
    { addends: ["LES", "ES", "S"], result: "220", n: 2 },
    { addends: ["LEV", "EV", "V"], result: "140", n: 1 },
    { addends: ["LEV", "EV", "V"], result: "220", n: 2 },
    { addends: ["LIS", "IS", "S"], result: "140", n: 1 },
    { addends: ["LIS", "IS", "S"], result: "220", n: 2 },
    { addends: ["LIST", "IST", "ST", "T"], result: "1490", n: 1 },
    { addends: ["LIST", "IST", "ST", "T"], result: "1660", n: 2 },
    { addends: ["LISTY", "ISTY", "STY", "TY", "Y"], result: "15060", n: 1 },
    { addends: ["LISTY", "ISTY", "STY", "TY", "Y"], result: "15100", n: 2 },
    { addends: ["LOS", "OS", "S"], result: "140", n: 1 },
    { addends: ["LOS", "OS", "S"], result: "220", n: 2 },
    { addends: ["LOUKA", "OUKA", "UKA", "KA", "A"], result: "15060", n: 1 },
    { addends: ["LOUKA", "OUKA", "UKA", "KA", "A"], result: "15100", n: 2 },
    { addends: ["LOV", "OV", "V"], result: "140", n: 1 },
    { addends: ["LOV", "OV", "V"], result: "220", n: 2 },
    { addends: ["LUK", "UK", "K"], result: "140", n: 1 },
    { addends: ["LUK", "UK", "K"], result: "220", n: 2 },
    { addends: ["MAMA", "AMA", "MA", "A"], result: "1438", n: 1 },
    { addends: ["MATKA", "ATKA", "TKA", "KA", "A"], result: "15070", n: 1 },
    { addends: ["MATKA", "ATKA", "TKA", "KA", "A"], result: "26515", n: 2 },
    { addends: ["MED", "ED", "D"], result: "140", n: 1 },
    { addends: ["MED", "ED", "D"], result: "220", n: 2 },
    { addends: ["MOST", "OST", "ST", "T"], result: "1490", n: 1 },
    { addends: ["MOST", "OST", "ST", "T"], result: "1660", n: 2 },
    { addends: ["NOS", "OS", "S"], result: "140", n: 1 },
    { addends: ["NOS", "OS", "S"], result: "220", n: 2 },
    { addends: ["OBLAK", "BLAK", "LAK", "AK", "K"], result: "15060", n: 1 },
    { addends: ["OBLAK", "BLAK", "LAK", "AK", "K"], result: "15100", n: 2 },
    { addends: ["OKNO", "KNO", "NO", "O"], result: "1494", n: 1 },
    { addends: ["OKO", "KO", "O"], result: "143", n: 1 },
    { addends: ["OREL", "REL", "EL", "L"], result: "1490", n: 1 },
    { addends: ["OREL", "REL", "EL", "L"], result: "1660", n: 2 },
    { addends: ["OSA", "SA", "A"], result: "140", n: 1 },
    { addends: ["OSA", "SA", "A"], result: "220", n: 2 },
    { addends: ["OTEC", "TEC", "EC", "C"], result: "1490", n: 1 },
    { addends: ["OTEC", "TEC", "EC", "C"], result: "1660", n: 2 },
    { addends: ["OVOCE", "VOCE", "OCE", "CE", "E"], result: "14420", n: 1 },
    { addends: ["OVOCE", "VOCE", "OCE", "CE", "E"], result: "14460", n: 2 },
    { addends: ["PAN", "AN", "N"], result: "140", n: 1 },
    { addends: ["PAN", "AN", "N"], result: "220", n: 2 },
    { addends: ["PARK", "ARK", "RK", "K"], result: "1490", n: 1 },
    { addends: ["PARK", "ARK", "RK", "K"], result: "1660", n: 2 },
    { addends: ["PAS", "AS", "S"], result: "140", n: 1 },
    { addends: ["PAS", "AS", "S"], result: "220", n: 2 },
    { addends: ["PATA", "ATA", "TA", "A"], result: "1498", n: 1 },
    { addends: ["PEC", "EC", "C"], result: "140", n: 1 },
    { addends: ["PEC", "EC", "C"], result: "220", n: 2 },
    { addends: ["PES", "ES", "S"], result: "140", n: 1 },
    { addends: ["PES", "ES", "S"], result: "220", n: 2 },
    { addends: ["PLOD", "LOD", "OD", "D"], result: "1490", n: 1 },
    { addends: ["PLOD", "LOD", "OD", "D"], result: "1660", n: 2 },
    { addends: ["PLOT", "LOT", "OT", "T"], result: "1490", n: 1 },
    { addends: ["PLOT", "LOT", "OT", "T"], result: "1660", n: 2 },
    { addends: ["POLE", "OLE", "LE", "E"], result: "1490", n: 1 },
    { addends: ["POLE", "OLE", "LE", "E"], result: "1660", n: 2 },
    { addends: ["POT", "OT", "T"], result: "140", n: 1 },
    { addends: ["POT", "OT", "T"], result: "220", n: 2 },
    { addends: ["PRAHA", "RAHA", "AHA", "HA", "A"], result: "15075", n: 1 },
    { addends: ["PRAHA", "RAHA", "AHA", "HA", "A"], result: "23075", n: 2 },
    { addends: ["PRASE", "RASE", "ASE", "SE", "E"], result: "15060", n: 1 },
    { addends: ["PRASE", "RASE", "ASE", "SE", "E"], result: "15100", n: 2 },
    { addends: ["PUSA", "USA", "SA", "A"], result: "1490", n: 1 },
    { addends: ["PUSA", "USA", "SA", "A"], result: "1660", n: 2 },
    { addends: ["RAD", "AD", "D"], result: "140", n: 1 },
    { addends: ["RAD", "AD", "D"], result: "220", n: 2 },
    { addends: ["RADA", "ADA", "DA", "A"], result: "1498", n: 1 },
    { addends: ["RAK", "AK", "K"], result: "140", n: 1 },
    { addends: ["RAK", "AK", "K"], result: "220", n: 2 },
    { addends: ["ROK", "OK", "K"], result: "140", n: 1 },
    { addends: ["ROK", "OK", "K"], result: "220", n: 2 },
    { addends: ["ROSA", "OSA", "SA", "A"], result: "1490", n: 1 },
    { addends: ["ROSA", "OSA", "SA", "A"], result: "1660", n: 2 },
    { addends: ["SEN", "EN", "N"], result: "140", n: 1 },
    { addends: ["SEN", "EN", "N"], result: "220", n: 2 },
    { addends: ["SLIVA", "LIVA", "IVA", "VA", "A"], result: "15060", n: 1 },
    { addends: ["SLIVA", "LIVA", "IVA", "VA", "A"], result: "15100", n: 2 },
    { addends: ["SLON", "LON", "ON", "N"], result: "1490", n: 1 },
    { addends: ["SLON", "LON", "ON", "N"], result: "1660", n: 2 },
    { addends: ["SLOVO", "LOVO", "OVO", "VO", "O"], result: "15075", n: 1 },
    { addends: ["SLOVO", "LOVO", "OVO", "VO", "O"], result: "23075", n: 2 },
    { addends: ["SOVA", "OVA", "VA", "A"], result: "1490", n: 1 },
    { addends: ["SOVA", "OVA", "VA", "A"], result: "1660", n: 2 },
    { addends: ["STROM", "TROM", "ROM", "OM", "M"], result: "15060", n: 1 },
    { addends: ["STROM", "TROM", "ROM", "OM", "M"], result: "15100", n: 2 },
    { addends: ["SYN", "YN", "N"], result: "140", n: 1 },
    { addends: ["SYN", "YN", "N"], result: "220", n: 2 },
    { addends: ["TATA", "ATA", "TA", "A"], result: "1438", n: 1 },
    { addends: ["TUK", "UK", "K"], result: "140", n: 1 },
    { addends: ["TUK", "UK", "K"], result: "220", n: 2 },
    { addends: ["UCHO", "CHO", "HO", "O"], result: "1490", n: 1 },
    { addends: ["UCHO", "CHO", "HO", "O"], result: "1660", n: 2 },
    { addends: ["VLAS", "LAS", "AS", "S"], result: "1490", n: 1 },
    { addends: ["VLAS", "LAS", "AS", "S"], result: "1660", n: 2 },
    { addends: ["VODA", "ODA", "DA", "A"], result: "1490", n: 1 },
    { addends: ["VODA", "ODA", "DA", "A"], result: "1660", n: 2 }
  ];

  var WORD_LIST = [
    "PES", "LES", "MED", "DEN", "NOS", "ROK", "LUK", "SEN", "LEV", "HAD", "RAK", "LED",
    "LOS", "BOB", "PAN", "SYN", "BOK", "TUK", "BUK", "DUB", "LIS", "GOL", "OKO", "OSA",
    "HRA", "KUS", "PAS", "POT", "LOV", "BOJ", "PEC", "RAD",
    "VODA", "AUTO", "LAMA", "SOVA", "MAMA", "TATA", "HORA", "KOZA", "HUSA", "DUHA",
    "MOST", "LIST", "HRAD", "PLOT", "OKNO", "SLON", "PARK", "OTEC", "KLUK", "POLE",
    "OREL", "UCHO", "VLAS", "RADA", "PUSA", "PATA", "ROSA", "KOSA", "KUNA",
    "STROM", "SLOVO", "PRAHA", "BRATR", "MATKA", "HOLKA", "CHLAP", "LISTY", "SLIVA",
    "OVOCE", "HRACH", "PRASE", "HOLUB", "JELEN", "LOUKA", "PLOD", "OBLAK", "DOMOV"
  ];

  function suffixes(word) {
    var a = [], i;
    for (i = 0; i < word.length; i++) a.push(word.slice(i));
    return a;
  }

  var composeCache = {};
  /* Skládaný součet POLE + OLE + LE + E, výsledek je číslo. Seskupí dosazení podle součtu. */
  function composedBySum(word) {
    if (composeCache[word]) return composeCache[word];
    var addends = suffixes(word);
    var letters = lettersOf(word);
    var leads = leadsOf.apply(null, addends);
    var groups = {}, list = [];
    solveAssignment(letters, leads, function (m) {
      var s = 0, i, v;
      for (i = 0; i < addends.length; i++) {
        v = numeralValue(addends[i], m);
        if (v !== v) return false;
        s += v;
      }
      if (!groups[s]) groups[s] = [];
      groups[s].push(clone(m));
      return false; /* jen vedlejší efekt; řešení sbíráme ve groups */
    }, 100000);
    Object.keys(groups).forEach(function (s) {
      var sols = groups[s], n = sols.length;
      if (n >= 1 && n <= 8) list.push({ addends: addends, result: String(+s), solutions: sols });
    });
    composeCache[word] = list;
    return list;
  }

  /* Katalogy vzorců podle počtu řešení (počítá se jednou). */
  var T = { unique: [], multi: [] };

  function addPuzzle(bucket, p) {
    if (!p.solutions || !p.solutions.length) return;
    bucket.push(p);
  }

  function makeExpr(formula, sols, tag) {
    var p = parseFormula(formula);
    return {
      form: "expr",
      formula: formula,
      letters: p.letters.slice(),
      leads: p.leads,
      solutions: sols,
      tag: tag || "expr"
    };
  }

  function makeColumn(addends, result, sols, tag) {
    var nums = addends.concat([result]);
    return {
      form: "column",
      addends: addends.slice(),
      result: String(result),
      op: "+",
      letters: lettersOf.apply(null, nums),
      leads: leadsOf.apply(null, addends.concat(/[A-Z]/.test(String(result)) ? [String(result)] : [])),
      solutions: sols,
      tag: tag || "column"
    };
  }

  function letterAt(i) { return LETTERS_ABC.charAt(i % LETTERS_ABC.length); }

  function buildTemplates() {
    if (T.ready) return T;
    var X, Y, Z, n, formula, sols, key, byN, a, b, c;

    /* XX = N + X  (jako AA = 30 + A), vždy 1 řešení */
    for (X = 0; X < 8; X++) {
      var L = letterAt(X);
      n = 10 * (X === 0 ? 3 : (X % 9) + 1); /* různé N, X se dopočte? Lepší: volíme číslici d a N=10d */
    }
    for (a = 1; a <= 9; a++) {
      n = 10 * a;
      L = letterAt((a - 1) % 8);
      formula = L + L + " = " + n + " + " + L;
      sols = solveFormula(formula).solutions;
      addPuzzle(sols.length === 1 ? T.unique : T.multi, makeExpr(formula, sols, "lehky"));
    }

    /* XX + X = N ; XX + X + X = N */
    for (a = 1; a <= 9; a++) {
      L = letterAt((a + 2) % 8);
      formula = L + L + " + " + L + " = " + (12 * a);
      sols = solveFormula(formula).solutions;
      addPuzzle(sols.length === 1 ? T.unique : T.multi, makeExpr(formula, sols, "lehky"));
      formula = L + L + " + " + L + " + " + L + " = " + (13 * a);
      sols = solveFormula(formula).solutions;
      addPuzzle(sols.length === 1 ? T.unique : T.multi, makeExpr(formula, sols, "lehky"));
    }

    /* X · X = X + X  (jen X=2) a podobné, různé písmeno */
    ["A \u00b7 A = A + A", "B \u00b7 B = B + B + B", "C \u00b7 C = C + C + C + C"].forEach(function (f) {
      sols = solveFormula(f).solutions;
      addPuzzle(sols.length === 1 ? T.unique : T.multi, makeExpr(f, sols, "lehky"));
    });

    /* A · A = B  (2 řešení) */
    formula = "A \u00b7 A = B";
    sols = solveFormula(formula).solutions;
    addPuzzle(sols.length === 1 ? T.unique : T.multi, makeExpr(formula, sols, "lehky-vse"));

    /* C · C = D + D (1 řešení) */
    formula = "C \u00b7 C = D + D";
    sols = solveFormula(formula).solutions;
    addPuzzle(sols.length === 1 ? T.unique : T.multi, makeExpr(formula, sols, "lehky"));

    /* E · E + E = DD − D (2 řešení) – střední */
    formula = "E \u00b7 E + E = DD \u2212 D";
    sols = solveFormula(formula).solutions;
    addPuzzle(sols.length === 1 ? T.unique : T.multi, makeExpr(formula, sols, "stredni"));

    /* XY + Y = N  a  XY + X = N, seskupené podle N */
    function group2(fn, tag) {
      byN = {};
      for (a = 1; a <= 9; a++) for (b = 0; b <= 9; b++) if (a !== b) {
        n = fn(a, b);
        if (!byN[n]) byN[n] = [];
        byN[n].push({ X: a, Y: b });
      }
      Object.keys(byN).forEach(function (ns) {
        var group = byN[ns];
        if (group.length < 1 || group.length > 8) return;
        /* vezmeme písmena A,B nebo K,L podle parity N */
        var nN = +ns;
        var pair = (nN % 2 === 0) ? ["A", "B"] : ["K", "L"];
        /* vzorec postavíme podle tagu */
      });
      return byN;
    }

    function emitXY(fnMake, fnN, lettersXY, tag) {
      byN = {};
      for (a = 1; a <= 9; a++) for (b = 0; b <= 9; b++) if (a !== b) {
        n = fnN(a, b);
        if (n < 10) continue;
        if (!byN[n]) byN[n] = [];
        byN[n].push({ X: a, Y: b });
      }
      Object.keys(byN).forEach(function (ns) {
        var group = byN[ns], nN = +ns;
        if (group.length < 1 || group.length > 8) return;
        var X = lettersXY[0], Y = lettersXY[1];
        formula = fnMake(X, Y, nN);
        sols = solveFormula(formula).solutions;
        if (sols.length !== group.length) {
          /* řešič je rozhodující */
        }
        if (sols.length >= 1 && sols.length <= 8) {
          addPuzzle(sols.length === 1 ? T.unique : T.multi, makeExpr(formula, sols, tag));
        }
      });
    }

    emitXY(function (X, Y, nN) { return X + Y + " + " + Y + " = " + nN; }, function (x, y) { return 10 * x + 2 * y; }, ["A", "B"], "lehky");
    emitXY(function (X, Y, nN) { return X + Y + " + " + X + " = " + nN; }, function (x, y) { return 11 * x + y; }, ["K", "L"], "lehky");
    emitXY(function (X, Y, nN) { return X + Y + " \u2212 " + Y + " = " + nN; }, function (x, y) { return 10 * x; }, ["A", "B"], "stredni");
    /* XY − Y = 10X má typicky 9 řešení (Y ≠ X) – už odfiltrováno >8, takže spadnou jen výjimky. */

    /* AAA + BB + C = N */
    byN = {};
    for (a = 1; a <= 9; a++) for (b = 0; b <= 9; b++) if (b !== a)
      for (c = 0; c <= 9; c++) if (c !== a && c !== b) {
        n = 111 * a + 11 * b + c;
        if (!byN[n]) byN[n] = [];
        byN[n].push(1);
      }
    Object.keys(byN).forEach(function (ns) {
      if (byN[ns].length < 1 || byN[ns].length > 6) return;
      formula = "AAA + BB + C = " + ns;
      sols = solveFormula(formula).solutions;
      if (sols.length >= 1 && sols.length <= 6) {
        addPuzzle(sols.length === 1 ? T.unique : T.multi, makeExpr(formula, sols, "stredni"));
      }
    });

    /* AB · AB = CAB typ (střední/těžší) – necháme řešič, jen malý rozsah: AB·AB = CAB */
    formula = "AB \u00b7 AB = CAB";
    sols = solveFormula(formula).solutions;
    if (sols.length >= 1 && sols.length <= 8) {
      addPuzzle(sols.length === 1 ? T.unique : T.multi, makeExpr(formula, sols, "tezky"));
    }

    T.ready = true;
    return T;
  }

  function promptFor(nsol, wantCountLabel, rnd) {
    if (nsol <= 1) return "one";
    if (wantCountLabel || (nsol >= 3 && rnd && rnd() < 0.5)) return "all-n";
    return "all";
  }

  /* 2–4: „všechna N řešení“, od 5: „všech N řešení“. */
  function promptText(p, n) {
    if (p === "all") return "Najdi všechna řešení.";
    if (p === "all-n") {
      n = +n;
      if (n >= 5) return "Najdi všech " + n + " řešení.";
      return "Najdi všechna " + n + " řešení.";
    }
    return "";
  }

  function withPrompt(task, rnd) {
    var n = task.solutions.length;
    var pr = promptFor(n, task.tag && task.tag.indexOf("vse") >= 0, rnd);
    task.prompt = pr;
    task.promptText = promptText(pr, n);
    return task;
  }

  function sigOf(task) {
    if (task.form === "column") return "C:" + task.addends.join("+") + "=" + task.result;
    return "E:" + task.formula;
  }

  /* Skupina typů, ať na listu nejsou samé „AB + B = N“. */
  function familyOf(task) {
    if (task.form === "column") {
      return task.tag === "skladane" ? "skladane-" + task.addends[0].length : "slovo-" + task.addends.length;
    }
    var f = String(task.formula).replace(/[0-9]+/g, "N").replace(/[A-Z]/g, "X");
    return f;
  }

  /* p=a sčítání, p=v všechny operace. Bez parametru = v, ať staré odkazy dají stejný list. */
  function normalize(o) {
    o = o || {};
    var cfg = {
      diff: DIFFS.indexOf(o.diff) >= 0 ? o.diff : "s",
      count: COUNTS.indexOf(+o.count) >= 0 ? +o.count : 8,
      seed: /^\d{1,9}$/.test(String(o.seed)) ? String(o.seed) : "1",
      ops: o.ops === "a" ? "a" : "v"
    };
    return cfg;
  }

  function isAdditionOnly(t) {
    if (!t) return false;
    if (t.form === "column") return true;
    var toks = tokenize(t.formula || ""), i, ch, hasPlus = false;
    for (i = 0; i < toks.length; i++) {
      ch = toks[i];
      if (ch === "+") { hasPlus = true; continue; }
      if (ch === "\u2212" || ch === "\u00b7" || ch === ":" || ch === "*" || ch === "-") return false;
    }
    return hasPlus;
  }

  function pickFrom(arr, rnd, used, pred, fallbackMax) {
    var i, t, order = arr.map(function (_, i) { return i; });
    shuffle(order, rnd);
    for (i = 0; i < order.length; i++) {
      t = arr[order[i]];
      if (used[sigOf(t)]) continue;
      if (pred && !pred(t)) continue;
      return t;
    }
    if (fallbackMax != null) {
      for (i = 0; i < order.length; i++) {
        t = arr[order[i]];
        if (used[sigOf(t)]) continue;
        if (t.solutions && t.solutions.length >= 1 && t.solutions.length <= fallbackMax) return t;
      }
    }
    return null;
  }

  var wordSolCache = {};
  function wordSumTask(item) {
    var key = item.a + "+" + item.b + "=" + item.c;
    if (wordSolCache[key]) return wordSolCache[key];
    var sols = solveAddition([item.a, item.b], item.c, 12);
    var t = sols.length ? makeColumn([item.a, item.b], item.c, sols, "slovo") : null;
    wordSolCache[key] = t;
    return t;
  }

  function generate(input) {
    var cfg = normalize(input);
    var catalogs = buildTemplates();
    var rnd = mulberry32(hashSeed(cfg.seed + "|" + cfg.diff + "|" + cfg.count + (cfg.ops === "a" ? "|a" : "")));
    var n = cfg.count;
    var nMulti = n <= 4 ? 1 : Math.round(n * (cfg.diff === "l" ? 0.35 : 0.45));
    if (nMulti < 1) nMulti = 1;
    if (nMulti > n - 1 && n >= 2) nMulti = n - 1;
    var nUnique = n - nMulti;
    var used = {}, tasks = [], i, t, w, list, item;

    var uniquePool = catalogs.unique.filter(function (p) {
      if (cfg.diff === "l" && !(p.tag === "lehky" || p.tag === "lehky-vse")) return false;
      if (cfg.diff === "s" && p.tag === "tezky") return false;
      if (cfg.ops === "a" && !isAdditionOnly(p)) return false;
      return true;
    });
    var multiPool = catalogs.multi.filter(function (p) {
      if (cfg.diff === "l" && !(p.tag === "lehky" || p.tag === "lehky-vse")) return false;
      if (cfg.diff === "s" && p.tag === "tezky") return false;
      if (cfg.ops === "a" && !isAdditionOnly(p)) return false;
      return true;
    });

    var famCount = {};
    function canFamily(t) {
      var f = familyOf(t), c = famCount[f] || 0, cap = 2;
      if (cfg.diff === "l" && /X\+ X = N|XY \+ Y/.test(f)) cap = 2;
      if (n <= 6) cap = 1;
      return c < cap;
    }
    function accept(t) {
      if (!t || used[sigOf(t)] || !canFamily(t)) return null;
      used[sigOf(t)] = 1;
      famCount[familyOf(t)] = (famCount[familyOf(t)] || 0) + 1;
      return t;
    }

    function takeUnique() {
      if (cfg.diff !== "l") {
        /* občas slovní součet */
        if (rnd() < (cfg.diff === "t" ? 0.55 : 0.4) && WORD_SUMS.length) {
          var order = WORD_SUMS.map(function (_, i) { return i; });
          shuffle(order, rnd);
          var k, ws, tries = 0;
          for (k = 0; k < order.length && tries < 10; k++) {
            if (used["C:" + WORD_SUMS[order[k]].a + "+" + WORD_SUMS[order[k]].b + "=" + WORD_SUMS[order[k]].c]) continue;
            ws = wordSumTask(WORD_SUMS[order[k]]);
            tries++;
            if (!ws || used[sigOf(ws)] || !canFamily(ws)) continue;
            if (ws.solutions.length === 1) return ws;
          }
        }
      }
      if (cfg.diff === "t" && rnd() < 0.35) {
        t = takeComposed(1, 1);
        if (t) return t;
      }
      return pickFrom(uniquePool, rnd, used, function (p) { return p.solutions.length === 1 && canFamily(p); }, 1);
    }

    function takeMulti() {
      if (cfg.diff === "t" && rnd() < 0.5) {
        t = takeComposed(2, 6);
        if (t) return t;
      }
      if (cfg.diff !== "l" && rnd() < 0.15) {
        t = takeComposed(2, 6);
        if (t) return t;
      }
      return pickFrom(multiPool, rnd, used, function (p) { return p.solutions.length >= 2 && p.solutions.length <= 8 && canFamily(p); }, 8);
    }

    function takeComposed(minSol, maxSol) {
      var maxLen = cfg.diff === "t" ? 5 : 4;
      var order = COMPOSED_SUMS.map(function (_, i) { return i; });
      shuffle(order, rnd);
      var k, item, sols, t0;
      for (k = 0; k < order.length; k++) {
        item = COMPOSED_SUMS[order[k]];
        if (item.addends[0].length > maxLen) continue;
        if (item.n != null && (item.n < minSol || item.n > maxSol)) continue;
        if (used["C:" + item.addends.join("+") + "=" + item.result]) continue;
        sols = solveAddition(item.addends, item.result, 12);
        if (sols.length < minSol || sols.length > maxSol) continue;
        t0 = makeColumn(item.addends, item.result, sols, "skladane");
        if (!canFamily(t0)) continue;
        return t0;
      }
      return null;
    }

    var need = [];
    for (i = 0; i < nUnique; i++) need.push("u");
    for (i = 0; i < nMulti; i++) need.push("m");
    shuffle(need, rnd);

    function takeAny() {
      var pool = uniquePool.concat(multiPool);
      return pickFrom(pool, rnd, used, function (p) {
        return p.solutions.length >= 1 && p.solutions.length <= 8 && canFamily(p);
      }, 8) || pickFrom(pool, rnd, used, function (p) {
        return p.solutions.length >= 1 && p.solutions.length <= 8;
      }, 8);
    }

    for (i = 0; i < need.length; i++) {
      t = accept(need[i] === "m" ? takeMulti() : takeUnique());
      if (!t) t = accept(need[i] === "m" ? takeUnique() : takeMulti());
      if (!t) t = accept(takeAny());
      if (!t) {
        t = takeAny();
        if (t && !used[sigOf(t)]) {
          used[sigOf(t)] = 1;
          famCount[familyOf(t)] = (famCount[familyOf(t)] || 0) + 1;
        } else t = null;
      }
      if (!t) continue;
      /* kopie, ať úloha na listu má vlastní prompt */
      tasks.push(withPrompt({
        form: t.form,
        formula: t.formula,
        addends: t.addends ? t.addends.slice() : undefined,
        result: t.result,
        op: t.op,
        letters: t.letters.slice(),
        leads: t.leads,
        solutions: t.solutions,
        tag: t.tag
      }, rnd));
    }

    return { cfg: cfg, tasks: tasks, ok: tasks.length === n, message: tasks.length === n ? "" : "Nepodařilo se sestavit dost různých úloh." };
  }

  var api = {
    DIFFS: DIFFS, COUNTS: COUNTS, WORD_LIST: WORD_LIST, WORD_SUMS: WORD_SUMS, COMPOSED_SUMS: COMPOSED_SUMS,
    hashSeed: hashSeed, mulberry32: mulberry32,
    numeralValue: numeralValue, tokenize: tokenize, parseFormula: parseFormula,
    solveFormula: solveFormula, solveAddition: solveAddition, solveAssignment: solveAssignment,
    holds: holds, sameSolSet: sameSolSet, solKey: solKey, formatMap: formatMap,
    formulaWithMap: formulaWithMap, applyMapToNumeral: applyMapToNumeral,
    suffixes: suffixes, composedBySum: composedBySum, buildTemplates: buildTemplates,
    normalize: normalize, generate: generate, promptText: promptText, isAdditionOnly: isAdditionOnly
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Alge = api;
})(this);
