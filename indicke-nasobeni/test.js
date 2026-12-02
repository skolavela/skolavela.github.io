/* node indicke-nasobeni/test.js */
const N = require("./nasob.js");
const assert = require("assert");

function checkGrid(g, label) {
  assert.ok(N.gridOk(g), "mřížka nesedí " + label + " " + g.a + " · " + g.b);
  assert.strictEqual(g.a * g.b, g.product);
  assert.strictEqual(N.fromPlaces(g.result), g.product, "výsledek z úhlopříček != součin " + g.a + " · " + g.b + " je " + N.fromPlaces(g.result));
  var r, c, p;
  for (r = 0; r < g.m; r++) {
    for (c = 0; c < g.n; c++) {
      p = g.top[c] * g.right[r];
      assert.strictEqual(g.cells[r][c].prod, p);
      assert.strictEqual(g.cells[r][c].tens, Math.floor(p / 10));
      assert.strictEqual(g.cells[r][c].units, p % 10);
    }
  }
  /* přenosy: raw[p] + carryIn[p] = result[p] + 10*carryIn[p+1] */
  var carry = 0;
  for (p = 0; p < g.places; p++) {
    assert.strictEqual(g.carryIn[p], carry);
    var s = g.raw[p] + carry;
    assert.strictEqual(s % 10, g.result[p], "číslice místa " + p + " u " + g.a + "·" + g.b);
    carry = Math.floor(s / 10);
  }
  assert.strictEqual(carry, 0, "přenos za nejvyšším místem u " + g.a + "·" + g.b);
}

/* --- známé příklady --- */
checkGrid(N.buildGrid(29, 7), "29·7");
assert.strictEqual(N.buildGrid(29, 7).product, 203);
assert.deepStrictEqual(N.buildGrid(29, 7).result, [3, 0, 2]); /* jednotky, desítky, stovky */
assert.ok(N.buildGrid(29, 7).hasCarry, "29·7 má přechod (4+6=10)");

checkGrid(N.buildGrid(23, 47), "23·47");
assert.strictEqual(N.buildGrid(23, 47).product, 1081);
assert.deepStrictEqual(N.buildGrid(23, 47).result, [1, 8, 0, 1]);
assert.ok(N.buildGrid(23, 47).hasCarry, "23·47 má přechod na stovkách");

checkGrid(N.buildGrid(23, 3), "23·3");
assert.strictEqual(N.buildGrid(23, 3).product, 69);
assert.deepStrictEqual(N.buildGrid(23, 3).result, [9, 6, 0]);
assert.ok(!N.buildGrid(23, 3).hasCarry, "23·3 je bez přechodu");

checkGrid(N.buildGrid(63, 14), "63·14");
assert.strictEqual(N.buildGrid(63, 14).product, 882);
checkGrid(N.buildGrid(129, 5), "129·5");
assert.strictEqual(N.buildGrid(129, 5).product, 645);
checkGrid(N.buildGrid(53, 42), "53·42");
assert.strictEqual(N.buildGrid(53, 42).product, 2226);
checkGrid(N.buildGrid(178, 29), "178·29");
assert.strictEqual(N.buildGrid(178, 29).product, 5162);

/* rozložení rámečků výsledku */
assert.deepStrictEqual(N.resultLayout(2, 1), { left: [2], bottom: [1, 0] });
assert.deepStrictEqual(N.resultLayout(2, 2), { left: [3, 2], bottom: [1, 0] });
assert.deepStrictEqual(N.resultLayout(3, 2), { left: [4, 3], bottom: [2, 1, 0] });

/* --- stabilní semínka --- */
function sigSheet(g) {
  return g.tasks.map(function (t) {
    return t.typ + ":" + t.a + "x" + t.b + "#" + t.solutions.length + "#" + t.prompt
      + (t.typ === "s" ? "#" + JSON.stringify(t.given) : "");
  }).join("|");
}

["21", "22", "32"].forEach(function (size) {
  ["0", "1", "m"].forEach(function (carry) {
    ["v", "s"].forEach(function (typ) {
      ["1", "42", "192975"].forEach(function (seed) {
        const a = N.generate({ size: size, count: 8, carry: carry, typ: typ, seed: seed });
        const b = N.generate({ size: size, count: 8, carry: carry, typ: typ, seed: seed });
        assert.ok(a.ok && b.ok, "generátor selhal " + size + " p=" + carry + " t=" + typ + " l=" + seed + " " + (a.message || b.message));
        assert.strictEqual(sigSheet(a), sigSheet(b), "nestabilní semínko " + size + " " + typ + " " + seed);
      });
    });
  });
});
const x = N.generate({ size: "21", count: 8, carry: "m", typ: "v", seed: "1" });
const y = N.generate({ size: "21", count: 8, carry: "m", typ: "v", seed: "2" });
assert.notStrictEqual(sigSheet(x), sigSheet(y), "různá semínka dala stejný list");

/* --- hrubá síla na vygenerovaných listech --- */
let nTasks = 0, nSotek = 0, nMulti = 0, nCarry = 0, nNoCarry = 0;
N.SIZES.forEach(function (size) {
  N.COUNTS.forEach(function (count) {
    N.CARRIES.forEach(function (carry) {
      N.TYPES.forEach(function (typ) {
        ["1", "7", "42", "99", "192975"].forEach(function (seed) {
          const g = N.generate({ size: size, count: count, carry: carry, typ: typ, seed: seed });
          assert.ok(g.ok, "list nejde sestavit " + size + " n=" + count + " p=" + carry + " t=" + typ + " l=" + seed + " " + g.message);
          assert.strictEqual(g.tasks.length, count);
          g.tasks.forEach(function (t, i) {
            nTasks++;
            t.solutions.forEach(function (sol) { checkGrid(sol, "řešení úlohy " + (i + 1)); });
            if (t.hasCarry) nCarry++; else nNoCarry++;
            if (carry === "0") assert.ok(!t.hasCarry, "úloha má přechod, ačkoli je filtr bez přechodu");
            if (carry === "1") assert.ok(t.hasCarry, "úloha je bez přechodu, ačkoli je filtr s přechodem");
            if (typ === "v") {
              assert.strictEqual(t.typ, "v");
              assert.strictEqual(t.solutions.length, 1);
              assert.strictEqual(t.a * t.b, t.product);
              assert.deepStrictEqual(t.given.top, t.top);
              assert.deepStrictEqual(t.given.right, t.right);
              t.given.tens.forEach(function (row) { row.forEach(function (v) { assert.strictEqual(v, null); }); });
            } else {
              nSotek++;
              const again = N.findSolutions(t.given, t.n, t.m, 40);
              assert.ok(again.length >= 1, "šotek bez řešení");
              assert.strictEqual(again.length, t.solutions.length,
                "počet řešení šotka nesedí: " + t.a + "·" + t.b
                + " uloženo " + t.solutions.length + " přepočet " + again.length);
              const keys = function (arr) {
                return arr.map(function (s) { return s.a + "x" + s.b; }).sort().join(",");
              };
              assert.strictEqual(keys(again), keys(t.solutions), "jiná množina řešení šotka");
              if (t.solutions.length === 1) {
                assert.strictEqual(t.prompt, "one");
                assert.strictEqual(t.promptText, "Doplň chybějící číslice.");
              } else {
                nMulti++;
                assert.ok(t.prompt === "all" || t.prompt === "all-n");
                assert.strictEqual(t.promptText, N.promptText(t.prompt, t.solutions.length));
              }
              /* aspoň něco je schované a aspoň něco zadané */
              const total = N.allSlots(t.n, t.m).length;
              const vis = N.countGiven(t.given);
              assert.ok(vis >= 1 && vis < total, "šotek má vidět " + vis + " z " + total);
            }
          });
        });
      });
    });
  });
});

/* české tvary zadání */
assert.strictEqual(N.promptText("one"), "Doplň chybějící číslice.");
assert.strictEqual(N.promptText("all"), "Najdi všechna řešení.");
[2, 3, 4].forEach(function (n) {
  assert.strictEqual(N.promptText("all-n", n), "Najdi všechna " + n + " řešení.");
});
[5, 6, 7, 8].forEach(function (n) {
  assert.strictEqual(N.promptText("all-n", n), "Najdi všech " + n + " řešení.");
});

console.log("OK, " + nTasks + " úloh ověřeno hrubou silou (" + nSotek + " šotek, z toho " + nMulti + " s více řešeními, "
  + nCarry + " s přechodem, " + nNoCarry + " bez). Semínka jsou stabilní.");
