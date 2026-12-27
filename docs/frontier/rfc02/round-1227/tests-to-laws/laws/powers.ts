// The side and the treatment of equality must both be inferred.
// Only the hypothesis that the answer is a nearby power is supplied.
import { strict as assert } from "node:assert";
const rules = ["below", "atMost", "atLeast", "above"] as const;
type Rule = typeof rules[number];

function predict(rule: Rule, a: bigint, x: bigint) {
  assert(a > 1n && x >= 1n);
  let p = 1n;
  while (p < x) p *= a;
  switch (rule) {
    case "below": return p === 1n ? undefined : p/a;
    case "atMost": return p === x ? p : p/a;
    case "atLeast": return p;
    case "above": return p === x ? p*a : p;
  }
}

export function powers(text: string) {
  const rows = text.trim().split("\n").map(s => s.split("\t"));
  const cases = rows.filter(r => r[0] === "seed");
  const fit = new Map<string, Rule>();
  for (const name of new Set(cases.map(r => r[2]))) {
    const seeds = cases.filter(r => r[2] === name);
    const candidates = rules.filter(rule => seeds.every(([,,,a,x,y]) =>
      predict(rule, BigInt(a), BigInt(x)) === BigInt(y)));
    console.log(name, "lines", seeds.map(r => r[1]).join(","), "fit", candidates.join("|"));
    assert.equal(candidates.length,1);
    fit.set(name,candidates[0]);
  }
  assert.equal(fit.size,2);
  for (const set of ["end","square"]) {
    for (const [name,rule] of fit) {
      const samples = rows.filter(r => r[0] === set && r[2] === name);
      if (set === "square" && name === "nextpow") continue;
      assert.equal(samples.length, set === "end" ? 150 : 4097);
      let outside = 0, rejected = 0, wrong = 0, positive = 0;
      const examples: string[] = [];
      for (const [,t,,a,x,y,wide,n,p] of samples) {
        const result = predict(rule, BigInt(a), BigInt(x))!;
        if (set === "square") {
          assert.equal(n,"2");
          assert.equal(y,p);
          assert.equal(BigInt(p),BigInt.asUintN(128,BigInt(a)**2n));
        }
        // In these two panels x is the type's maximum.
        assert.equal(result.toString(), wide, "BigInt disagreement at "+t+" "+a);
        if (result > BigInt(x)) {
          outside++;
          if (y === "OverflowError") rejected++;
          else assert(BigInt(y) < BigInt(x));
          continue;
        }
        if (result.toString() !== y) {
          wrong++;
          if (/^[1-9]/.test(y)) positive++;
          if (examples.length < (set === "end" ? 7 : 2)) examples.push(t+" base "+a+" got "+y+" want "+result+" floor "+n+" power "+p);
        }
      }
      console.log(set, name, "in range", samples.length-outside, "wrong", wrong,
        "positive wrong", positive, "out of range", outside, "OverflowError there", rejected);
      for (const line of examples) console.log(line);
    }
  }
}

if (import.meta.main) powers(await Bun.file(process.argv[2]).text());
