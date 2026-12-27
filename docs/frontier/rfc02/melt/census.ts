// Replay the two earlier draws and the controls, with their original
// inputs. Only the previous scores, not the specialiser, are needed.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { type Type, argumentsOf, instantiate, methodId } from "./entry";
import { field, loadCode, loadData, nil, pair, zero } from "./values";
import { entries } from "./check";
import { term } from "./prepare";
import { lot } from "./draw";
import { exported, dispatch } from "./pool";
import { example, examples } from "./inputs";
import { samples } from "./samples";
import { follow, touched } from "./trips";

function census(index: number) {
  const { root } = loadCode(term + "/step");
  const control = index < 10 ? entries(process.env.STARTS!)[index] : undefined;
  const bank = new Map();
  const entry = () => {
    if (control) return { ...control, ts: Array<Type>(control.argc).fill("Int64") };
    const pick = [...lot(), ...lot(true)][index - 10];
    const boot = loadData(process.env.IMAGES + "/" + pick.suite);
    const m = exported(pick.suite, boot).entries.get(pick.object)!;
    const { state } = dispatch(root, boot, m.f!, pick.ts, bank);
    assert.equal(methodId(state), pick.object);
    return { state: pair(boot.a, state.b), name: m.name, ts: pick.ts };
  };
  const { state, name, ts } = entry();
  const inputs = control ? samples(name, ts.length, 1000) :
    Array.from({ length: 8 }, (_, i) => (index >= 40 ? examples : example)(ts, i));
  let previous = state;
  const trials = [];
  for (const [i, data] of inputs.entries()) {
    if (i % 4 === 0) previous = state;
    const { args, heap } = argumentsOf(control ? previous : state, ts, data, i % 3 === 0, 100000 + i * 100);
    const made = control ? field(previous, 1).b.a.b.a : zero;
    const initial = instantiate(state, args, heap, nil, made);
    const result = follow(root, initial, bank, control ? 10000 : 2000);
    previous = result.s;
    for (const l of result.loops) trials.push({ trial: i + 1, depth: l.depth, name: l.name, from: l.from,
      to: l.to, n: l.trips.length, vector: touched(l), r: l.trips.reduce((n,t) => n+t.reads,0),
      w: l.trips.reduce((n,t) => n+t.writes,0) });
  }
  const best = new Map<string, typeof trials[number]>();
  for (const t of trials) {
    const key = [t.depth, t.name, t.from, t.to, t.vector].join("/");
    if (!best.has(key) || best.get(key)!.n < t.n) best.set(key, t);
  }
  return { index, name, loops: [...best.values()] };
}

if (process.argv[2]) console.log(JSON.stringify(census(+process.argv[2])));
else {
  const scores = ["numeric-controls","numeric-all", "numeric-fresh"].flatMap(file =>
    readFileSync(import.meta.dir + "/../../../../desk/own/wider/" + file + ".jsonl", "utf8")
      .trim().split("\n").map(l => JSON.parse(l)).filter(r => file !== "numeric-all" || r.index >= 10));
  assert.equal(scores.length, 70);
  for (const { index, name, first } of [...scores.slice(10), ...scores.slice(0, 10)]) {
    const p = Bun.spawnSync(["timeout", "-k", "2s", "598s", "bun", import.meta.path, String(index)], {stderr:"inherit"});
    assert(p.success, name);
    const row = JSON.parse(p.stdout.toString());
    assert.equal(row.name, name);
    console.log(JSON.stringify({ ...row, melt: !first }));
  }
}
