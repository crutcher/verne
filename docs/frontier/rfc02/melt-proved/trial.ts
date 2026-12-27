// Select an entry, compile once without sample values, and test precisely
// the graph sent to the checker. No fallback contributes a return.
import { strict as assert } from "node:assert";
import { resolve } from "node:path";
import { writeFileSync } from "node:fs";
import { type V, type Code, pair, field, nil, zero, equal, loadCode, loadData } from "../melt/values";
import { type Type, methodId, verifyEntry, argumentsOf, instantiate, items } from "../melt/entry";
import { type Bank, markTables, run, stats } from "../melt/counter";
import { entries, stack, input } from "../melt/check";
import { ended } from "../melt/baseline";
import { term } from "../melt/prepare";
import { dispatch, exported } from "../melt/pool";
import { examples } from "../melt/inputs";
import { caught, example } from "../melt/measure";
import { type Method, nested, samples, result } from "../melt/samples";
import { lot } from "../melt/draw";
import { userEntry } from "./export";
import { specialise } from "./emit";
import { enter, step, audit, location } from "./run";
import { wire } from "./input";

type Entry = { state: V; name: string; ts: Type[]; fn: V; control?: Method };
export function selected(root: Code, group: string, index: number): Entry {
  if (group === "controls") {
    const control = entries(process.env.STARTS!)[index];
    const { state, name, argc, boot } = control;
    const first = run(root, input(boot));
    assert(first && equal(first, state));
    return { control, state, name, ts: Array<Type>(argc).fill("Int64"),
      fn: field(field(field(boot, 6).b.a.b, 1), 1) };
  }
  const pick = lot(group === "blind" ? group : group === "fresh")[index];
  const boot = loadData(process.env.IMAGES + "/" + pick.suite);
  markTables(boot);
  const row = exported(pick.suite, boot).entries.get(pick.object)!;
  assert.equal(row.header, pick.header);
  const { state, args } = dispatch(root, boot, row.f!, pick.ts, new Map());
  assert.equal(methodId(state), pick.object);
  verifyEntry(state, args);
  return { state: pair(boot.a, state.b), name: row.name, ts: pick.ts, fn: row.f! };
}

function test(root: Code, graph: ReturnType<typeof specialise>["made"], entry: Entry, group: string) {
  const block = graph.blocks[0];
  const { state, ts, name, fn, control } = entry;
  const bank: Bank = new Map();
  const fixed = control && stack(nested(control, root, bank)).b.b;
  const trials = control ? samples(name, ts.length, 32) : undefined;
  const count = trials?.length ?? 8;
  let previous = state, returns = 0, throws = 0, checked = 0, first = "";
  const results: string[] = [];
  const counts = stats();
  for (let trial = 0; trial < count; trial++) {
    if (trial % 4 === 0) previous = state;
    const data = trials ? trials[trial] : group === "old" ? example(ts, trial) : examples(ts, trial);
    const { args, heap } = argumentsOf(control ? previous : state, ts, data, trial % 3 === 0, 100000 + trial * 100);
    const made = control ? field(previous, 1).b.a.b.a : zero;
    const initial = instantiate(state, args, heap, nil, made);
    let how = "";
    for (const top of [true, false]) {
      let s = top ? initial : fixed ? instantiate(state, args, heap, fixed, made) : caught(root, initial, fn, args, bank);
      const height = items(stack(s)).length;
      const cursor = enter(block, s, graph.bounded);
      for (let n = 0; ; n++) {
        if (n >= (control ? 10000 : 2000)) { first ||= "sample move limit"; break; }
        const next = run(root, input(s), undefined, undefined, bank);
        assert(next, "Core exhausted its fuel");
        const end = field(next, 9).b;
        const escapes = ended(next) ? end.a.n === 0n || end.a.n === 2n : items(stack(next)).length < height;
        const out = step(cursor, counts);
        if (!out.state) {
          if (!escapes || !["return", "throw"].includes(out.why!)) {
            first ||= "sample " + (trial + 1) + " " + out.why + " at " + location(cursor.block);
          } else if (top) {
            how = end.a.n === 0n ? "return" : "throw";
            assert.equal(out.why, how);
            if (control) { result(name, trials![trial], next); previous = next; }
            if (group === "file") {
              const v = end.b.a;
              const answer = how === "return" && v.a.n === 10n ? "bits " + field(v, 2).n : how;
              results.push(name + "(" + data.join(", ") + ") = " + answer);
            }
          } else {
            assert.equal(out.why, how);
            if (how === "return") returns++;
            else throws++;
          }
          break;
        }
        assert(!escapes && equal(out.state, next), "state mismatch at " + location(cursor.block));
        checked++;
        s = next;
      }
      if (!how) break;
    }
  }
  if (counts.code + counts.defs) first ||= "runtime table read";
  if (!first) assert.equal(returns + throws, count);
  return { count, returns, throws, checked, first, results: results.length ? results : undefined };
}

const elapsed = (start: number) => +(0.001 * (performance.now() - start)).toFixed(3);
export function trial(group: string, index: number, file?: string, name?: string) {
  const { root } = loadCode(term + "/step");
  const entry = file ? userEntry(root, file, name!, index) : selected(root, group, index);
  const start = performance.now();
  const p = specialise(root, entry.state, entry.ts);
  const { blocks } = p.made;
  const analysis = audit(blocks);
  const summary = { group, index, name: entry.name, blocks: blocks.length, bounded: p.made.bounded.size, ...analysis };
  const { data, ...sizes } = wire(p);
  const generation = elapsed(start);
  const bench = resolve(import.meta.dir, "../../../../bazel-bin/docs/frontier/rfc02/melt-proof/checker/bench/bench");
  const buffer = Buffer.from(data);
  const before = performance.now();
  const result = Bun.spawnSync([bench], { stdin: buffer, stderr: "inherit" });
  const seconds = elapsed(before);
  const verdict = result.stdout.toString().trim();
  const accepted = result.success && verdict === "1";
  const reason = !result.success ? "checker exit " + (result.signalCode ?? result.exitCode) :
    verdict === "0" ? "checker rejected" : accepted ? "" : "unexpected checker output";
  const metrics = { ...summary, ...sizes, generation, seconds, accepted, reason };
  const path = file && accepted ? resolve(process.env.EVAL_WORK!, name + ".wire") : undefined;
  if (path) writeFileSync(path, data);
  try {
    const progress = test(root, p.made, entry, group);
    return { ...metrics, path, ...progress, sampleStop: progress.first || undefined, first: analysis.first || progress.first };
  } catch (err) {
    const failure = err instanceof Error ? err.message : String(err);
    return { ...metrics, path, first: analysis.first || failure, failure };
  }
}
if (import.meta.main) {
  const [group, index, file, name] = process.argv.slice(2);
  console.log(JSON.stringify(trial(group, +index, file, name)));
}
