// One fresh CLI per row. See README.md for the fields and the independent
// Julia check of every difference. Counts are for whole programs.
import { strict as assert } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";

const [cli, label, ...sets] = process.argv.slice(2);
const work = process.env.EVAL_WORK;
assert(cli && label && sets.length && work);
const counts = new Map<string, number[]>();
const reasons = new Map<string, number>();
const example = new Set<string>();

function run(source: string): [string,string] {
  const r = Bun.spawnSync([cli!, "--recursion", "/dev/stdin"], {
    stdin: Buffer.from(source + "\n"), stdout: "pipe", stderr: "pipe", timeout: 10000,
  });
  const out = r.stdout.toString(), err = r.stderr.toString();
  if (!err && r.exitCode === 0 && /^[^\n]+\n$/.test(out)) return [out.trimEnd(), "-"];
  assert(r.exitCode === 1 && out === "", source + out + err);
  const refused = /^ERROR: LoadError: not supported by verne yet(?: \[(R\d+)\])?\n/.exec(err);
  if (refused) return ["refused", refused[1] ?? "unsupported"];
  if (err.includes("MethodError:")) return ["miss", "-"];
  if (/UndefVarError:.+static parameter/.test(err)) return ["undefined", "-"];
  throw Error(source + "\n" + err);
}

for (const set of sets) {
  const prefix = work + "/paths-" + set;
  const read = (ext: string) => readFileSync(prefix + "." + ext, "utf8").trimEnd().split("\n");
  const rows = read("tsv"), predictions = read("predicted");
  assert.equal(rows.length, predictions.length);
  const results: string[] = [];
  for (const [i,row] of rows.entries()) {
    const fields = row.split("\t");
    assert.equal(fields.length,6);
    const [family,source,raw,retry,observed,rc] = fields as [string,string,string,string,string,string];
    assert.equal(fields.slice(0,4).join("\t"),predictions[i]);
    if (set === "new") {
      assert(rc === "undefined" ? /^missing [ST]$/.test(observed) : observed === rc);
    } else {
      assert.equal(retry,observed);
    }
    const rule = raw.includes(":undefined") ? "undefined" : raw.replace(/^\((.*),\)$/, "$1");
    const [got,reason] = run(source);
    const category = got === "refused" ? "refused" : got !== rule ? "wrong" : got === rc ? "same" : "variant";
    const target = ["miss","undefined"].includes(rule) ? rule : "value";
    results.push([row,got,category,reason,target].join("\t"));
    if (category === "refused") {
      const key = [reason,target].join("/");
      reasons.set(key, (reasons.get(key) ?? 0) + 1);
    }
    for (const k of [family,"total"]) {
      const ns = counts.get(k) ?? [0,0,0,0,0,0];
      const indicators = [true,category === "same",category === "variant",
        category === "refused",category === "wrong",category === "refused" && target === "value"];
      counts.set(k,ns.map((n,j) => n + Number(indicators[j])));
    }
    if (category === "wrong" || (category === "refused" && target === "value")) {
      const kind = [family,category,reason].join("/");
      if (!example.has(kind)) console.log(kind,source,"expected",rule,"got",got);
      example.add(kind);
    }
  }
  writeFileSync(prefix + "." + label,results.join("\n") + "\n");
}
console.log("family calls same variant refused wrong refused-value");
for (const [key,ns] of [...counts].sort()) console.log(key,...ns);
for (const [why,n] of [...reasons].sort()) console.log(why,n);
