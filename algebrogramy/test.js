/* node algebrogramy/test.js */
const A = require("./alge.js");
const assert = require("assert");

function eqSet(a, b) {
  assert.ok(A.sameSolSet(a, b), "očekáváno " + JSON.stringify(b) + ", je " + JSON.stringify(a));
}

/* --- Hejného vzory (H-MAT): řešič musí dát stejný počet řešení --- */
eqSet(A.solveFormula("AA = 30 + A").solutions, [{ A: 3 }]);
eqSet(A.solveFormula("AB + B = 32").solutions, [{ A: 2, B: 6 }, { A: 3, B: 1 }]);
eqSet(A.solveFormula("A · A = A + A").solutions, [{ A: 2 }]);
eqSet(A.solveFormula("B · B = B + B + B").solutions, [{ B: 3 }]);
eqSet(A.solveFormula("C · C = C + C + C + C").solutions, [{ C: 4 }]);
eqSet(A.solveFormula("A · A = B").solutions, [{ A: 2, B: 4 }, { A: 3, B: 9 }]);
eqSet(A.solveFormula("C · C = D + D").solutions, [{ C: 4, D: 8 }]);
eqSet(A.solveFormula("E · E + E = DD − D").solutions, [{ E: 4, D: 2 }, { E: 5, D: 3 }]);

/* slovní sčítání */
const pole = A.solveAddition(["PES", "LES"], "POLE", 5);
assert.strictEqual(pole.length, 1);
assert.strictEqual(A.numeralValue("PES", pole[0]) + A.numeralValue("LES", pole[0]), 1094);

const money = A.solveAddition(["SEND", "MORE"], "MONEY", 5);
assert.strictEqual(money.length, 1);
assert.strictEqual(A.numeralValue("SEND", money[0]) + A.numeralValue("MORE", money[0]), A.numeralValue("MONEY", money[0]));

/* úvodní nula zakázaná, vše nuly není řešení */
assert.strictEqual(A.solveFormula("AA = A + A").solutions.length, 0);

/* --- stabilní semínka --- */
function sigSheet(g) {
  return g.tasks.map(function (t) {
    return (t.formula || (t.addends.join("+") + "=" + t.result)) + "#" + t.solutions.length + "#" + t.prompt;
  }).join("|");
}
["l", "s", "t"].forEach(function (diff) {
  ["1", "42", "192975"].forEach(function (seed) {
    const a = A.generate({ diff: diff, count: 8, seed: seed });
    const b = A.generate({ diff: diff, count: 8, seed: seed });
    assert.ok(a.ok && b.ok, "generátor selhal " + diff + " " + seed);
    assert.strictEqual(sigSheet(a), sigSheet(b), "nestabilní semínko " + diff + " " + seed);
  });
});
const x = A.generate({ diff: "s", count: 8, seed: "1" });
const y = A.generate({ diff: "s", count: 8, seed: "2" });
assert.notStrictEqual(sigSheet(x), sigSheet(y), "různá semínka dala stejný list");

/* --- hrubá síla: počet řešení u každé vygenerované úlohy --- */
let nTasks = 0;
["l", "s", "t"].forEach(function (diff) {
  A.COUNTS.forEach(function (count) {
    ["1", "7", "42", "99", "192975"].forEach(function (seed) {
      const g = A.generate({ diff: diff, count: count, seed: seed });
      assert.ok(g.ok, "list nejde sestavit " + diff + " n=" + count + " l=" + seed + " " + g.message);
      assert.strictEqual(g.tasks.length, count);
      g.tasks.forEach(function (t, i) {
        nTasks++;
        assert.ok(t.solutions.length >= 1 && t.solutions.length <= 8, "divný počet řešení úloha " + (i + 1));
        let again;
        if (t.form === "expr") again = A.solveFormula(t.formula, 40).solutions;
        else again = A.solveAddition(t.addends, t.result, 40);
        assert.ok(A.sameSolSet(t.solutions, again),
          "počet řešení nesedí: " + (t.formula || t.addends.join("+") + "=" + t.result)
          + " uloženo " + t.solutions.length + " přepočet " + again.length);
        t.solutions.forEach(function (m) {
          t.letters.forEach(function (L) {
            assert.ok(m[L] >= 0 && m[L] <= 9);
            if (t.leads[L]) assert.notStrictEqual(m[L], 0, "úvodní nula u " + L);
          });
        });
        if (t.solutions.length === 1) {
          assert.strictEqual(t.prompt, "one");
          assert.strictEqual(t.promptText, "");
        } else {
          assert.ok(t.prompt === "all" || t.prompt === "all-n");
          assert.strictEqual(t.promptText, A.promptText(t.prompt, t.solutions.length));
        }
      });
    });
  });
});


/* --- české tvary zadání podle počtu řešení --- */
assert.strictEqual(A.promptText("one"), "");
assert.strictEqual(A.promptText("all"), "Najdi všechna řešení.");
[2, 3, 4].forEach(function (n) {
  assert.strictEqual(A.promptText("all-n", n), "Najdi všechna " + n + " řešení.");
});
[5, 6, 7, 8].forEach(function (n) {
  assert.strictEqual(A.promptText("all-n", n), "Najdi všech " + n + " řešení.");
});

/* lehčí list neobsahuje slovní ani skládané součty */
const leh = A.generate({ diff: "l", count: 12, seed: "555" });
leh.tasks.forEach(function (t) {
  assert.ok(t.tag === "lehky" || t.tag === "lehky-vse", "lehčí list má " + t.tag);
});

/* --- operace: starý odkaz (bez p / ops=v) dá stejný list; sčítání jen + --- */
["l", "s", "t"].forEach(function (diff) {
  ["1", "42", "192975"].forEach(function (seed) {
    const legacy = A.generate({ diff: diff, count: 8, seed: seed });
    const allops = A.generate({ diff: diff, count: 8, seed: seed, ops: "v" });
    assert.strictEqual(sigSheet(legacy), sigSheet(allops), "ops=v změnil starý list " + diff + " " + seed);
  });
});
const mix192975 = A.generate({ diff: "s", count: 8, seed: "192975" });
assert.ok(mix192975.tasks.some(function (t) { return !A.isAdditionOnly(t); }), "list 192975 má mít i jinou operaci než +");

let nAdd = 0;
["l", "s", "t"].forEach(function (diff) {
  A.COUNTS.forEach(function (count) {
    ["1", "7", "42", "99", "192975"].forEach(function (seed) {
      const a = A.generate({ diff: diff, count: count, seed: seed, ops: "a" });
      const b = A.generate({ diff: diff, count: count, seed: seed, ops: "a" });
      assert.ok(a.ok, "sčítání nejde sestavit " + diff + " n=" + count + " l=" + seed + " " + a.message);
      assert.strictEqual(sigSheet(a), sigSheet(b), "nestabilní sčítání " + diff + " " + seed);
      a.tasks.forEach(function (t, i) {
        nAdd++;
        assert.ok(A.isAdditionOnly(t), "ve sčítání je jiná operace: " + (t.formula || t.addends.join("+")));
        let again;
        if (t.form === "expr") again = A.solveFormula(t.formula, 40).solutions;
        else again = A.solveAddition(t.addends, t.result, 40);
        assert.ok(A.sameSolSet(t.solutions, again), "sčítání: počet řešení nesedí úloha " + (i + 1));
      });
    });
  });
});
assert.notStrictEqual(
  sigSheet(mix192975),
  sigSheet(A.generate({ diff: "s", count: 8, seed: "192975", ops: "a" })),
  "sčítání dalo stejný list jako všechny operace"
);

console.log("OK, " + nTasks + " úloh ověřeno hrubou silou, semínka jsou stabilní, sčítání " + nAdd + " úloh.");
