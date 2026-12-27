// The controls use the exported probes. The other entries are the successes
// of the second draw in melt (rank in lot.tsv, including throw-only rows).
import { strict as assert } from "node:assert";
import { type V, type Code, field, loadData, pair, equal } from "../melt/values";
import { methodId, type Type, verifyEntry } from "../melt/entry";
import { lot } from "../melt/draw";
import { entries, input } from "../melt/check";
import { exported, dispatch } from "../melt/pool";
import { images } from "../melt/images";
import { run, markTables } from "../melt/counter";

export const ranks = [1,6,11,12,13,14,15,16,17,18,19,20,21,23,24,25,26,28,29];
export const indices = [...Array(10).keys(), ...ranks.map(r => r + 9)];
export const timed = [34,28,29,30,33,37,38,27,15,22,3,4,41,40,0];

export type Sample = {
  index: number; suite: string; name: string; state: V; boot: V; ts: Type[]; fn: V;
};

export function sample(root: Code, index: number): Sample {
  if (index >= 40) {
    const suite = index === 40 ? "Caller" : "Collect";
    const name = index === 40 ? "s" : "collect_to!";
    const ts: Type[] = index === 40 ? ["Int64"] : lot()[0].ts;
    images[suite] = process.env.IMAGES + "/" + suite + "Image.antt";
    const boot = loadData(process.env.IMAGES + "/" + suite);
    markTables(boot);
    const [object, row] = [...exported(suite, boot).entries].find(([, r]) => r.name === name)!;
    if (index === 41) assert.equal(row.header, lot()[0].header);
    const { state, args } = dispatch(root, boot, row.f!, ts, new Map());
    assert.equal(methodId(state), object);
    verifyEntry(state, args);
    return { index, suite, boot, state: pair(boot.a, state.b), name, ts, fn: row.f! };
  }
  if (index < 10) {
    const m = entries(process.env.STARTS!)[index];
    const { name, argc, suite, boot, state } = m;
    assert(equal(run(root, input(boot))!, state));
    const fn = field(field(field(boot, 6).b.a.b, 1), 1);
    return { index, suite, boot, state, name, fn, ts: Array(argc).fill("Int64") };
  }
  const { suite, object, header, ts } = lot()[index - 10];
  const boot = loadData(process.env.IMAGES + "/" + suite);
  markTables(boot);
  const row = exported(suite, boot).entries.get(object)!;
  assert.equal(row.header, header);
  const { state, args } = dispatch(root, boot, row.f!, ts, new Map());
  assert.equal(methodId(state), object);
  verifyEntry(state, args);
  return { index, suite, boot, state: pair(boot.a, state.b), name: row.name, ts, fn: row.f! };
}
