// Ask the evaluator and a set of candidate formulas the same open
// question. The printout is a hint. Only Rows is used as a proof.
import { types, type Arg, type Formula } from "./formulas";

export function question(name: string, signature: string) {
  if (!name || /["\\\p{C}]/u.test(name)) throw Error("Expected a plain function name");
  const base = name.startsWith("Base.");
  const target = (base ? "base" : "main") + ' (bytes "' + (base ? name.slice(5) : name) + '")';
  const predicate = /^typeof\(([^"\\()\s]+)\) Tuple\{Bool,Bool\}$/u.exec(signature);
  if (predicate) {
    const inputs = ["a", "b"].map(variable => ({ variable, ...types.Bool }));
    const apply = (a: string, b: string) => target + ' [ global main (bytes "' + predicate[1] +
      '"), literal (tuple (of_list [ bool ' + a + ', bool ' + b + ' ])) ]';
    const bit = ["false", "true"];
    const cases = bit.flatMap(a => bit.map(b => ({ args: a + " " + b, call: apply(a, b) })));
    return { name, signature, inputs, call: apply("a", "b"), cases };
  }
  const args = signature.split(" ");
  if (args.length > 3 || args.some(t => !Object.hasOwn(types, t))) {
    throw Error("Expected one to three arguments of type Int64, UInt8, Char or Bool");
  }
  const inputs = (args as Arg[]).map((t, j) => ({
    variable: (t === "Bool" ? "abc" : "xyz")[j], ...types[t],
  }));
  const values = inputs.map(i => "literal (" + i.ctor + " " + i.variable + ")").join(", ");
  return { name, signature, inputs, cases: undefined, call: `${target} [ ${values} ]` };
}
type Question = ReturnType<typeof question>;

const header = (mod: string) => `from RattleGenerated.Prelude use ThisTarget
mod ${mod} ⦃this_target : ThisTarget⦄ where

from Prim.Native.Nat use ℕ, ◌+◌, ◌-◌, ◌*◌, ◌%◌
from std.Bool use Bool, true, false, not, cond, ◌&&◌, ◌||◌
from std.List use List, [], ◌∷◌
from native.Bool use eqb, ltb, leb
from text.TextBytes use bytes
from Rattle.base.specs use int, fixed, u8k, chr, bool, tuple, of_list, ok, thrown, refused, unsupported
use Rattle.base.specs.Int64 as i
use Rattle.base.specs.Intrinsics as it
from Rattle.eval.specs.EvalIr use finished
from Rattle.ir.specs use main, base, literal, global
from Rattle.Image use image
from Rattle.Call use observe, Observation, direct, source, unbound, rejected, other_route
`;

export function scan(qs: Question[], fs: Formula[]) {
  const rows = qs.flatMap(q => (q.cases ?? [q]).map(c => "observe image " + c.call));
  const hints = fs.map(f => `(direct 0, (0, 0, []), finished (ok (${f.ctor} (${f.raw}))))`);
  // A single normalization retains earlier calls until it prints
  // the whole list. Bound each batch and print the formulas once.
  const batches: { mod: string; source: string; count: number }[] = [];
  for (let i = 0; i < rows.length; i += 24) {
    const items = rows.slice(i, i + 24);
    if (i + items.length === rows.length) items.push(...hints);
    const mod = "Scan" + (batches.length + 1);
    const source = header(mod) + `
abbrev pub batch : (x y z : ℕ) (a b c : Bool) → List Observation
batch x y z a b c = [
  ${items.join(",\n  ")} ]
`;
    batches.push({ mod, source, count: items.length });
  }
  return batches;
}

function readObservations(print: string, count: number) {
  // Only accept the outer spine of a fully printed list. Do not split
  // on cons cells in an argument, error value or returned expression.
  const rows = print.trim().replace(/^λ ⦃this_target⦄ x y z a b c\. /, "")
    .replace(/ ∷ \[\]$/, "").split(/ ∷ (?=\((?:direct |source |rejected |unbound,|other_route,))/);
  if (rows.length !== count) throw Error(`Expected ${count} observations, found ${rows.length}`);
  return rows.map(line => {
    const m = /^\((source \d+ \d+ \d+|direct \d+|unbound|rejected \d+|other_route), \((\d+), (\d+), ((?:\d+ ∷ )*\[\])\), finished \((ok|thrown) (.*)\)\)$/u.exec(line);
    // All six captures are mandatory.
    return m && { route: m[1]!, code: m[2]!, pc: m[3]!, symbol: m[4]!, outcome: m[5]!, value: m[6]! };
  });
}

const proofHeader = header("Rows") + `from RattleGenerated.Prelude use ◌<◌
from std.Path use refl, ◌≡◌, ◌∙◌, ap
from Rattle.lower.specs.BaseSource use base_process
from Rattle.Reduce use compute
from Rattle.Tie use lift, rank
from Rattle.base.specs use method_error, nothing
`;

type Batch = { print: string; count: number };
export function propose(qs: Question[], fs: Formula[], batches: Batch[], primary = qs.length) {
  const count = qs.reduce((n, q) => n + (q.cases?.length ?? 1), 0);
  const observations = batches.flatMap(b => readObservations(b.print, b.count));
  if (observations.length !== count + fs.length) throw Error("Missing observations");
  let cursor = 0;
  let proof = proofHeader;
  const table = qs.map((q, index) => {
    const id = index < primary ? "row" + String(index + 1).padStart(2, "0")
      : "extra" + String(index - primary + 1).padStart(2, "0");
    const size = q.cases?.length ?? 1;
    const block = observations.slice(cursor, cursor + size);
    cursor += size;
    const o = block[0];
    const gap = (reason: string) => ({ ...q, id: "", match: undefined, route: o?.route ?? "?", meaning: reason, stop: "inconclusive" });
    if (!o || o.route === "other_route") return gap("No single symbolic route and result");
    if (block.some(b => !b || b.route !== o.route || b.outcome !== o.outcome ||
        b.code !== o.code || b.pc !== o.pc || b.symbol !== o.symbol)) {
      return gap("Branches have different routes or endings");
    }
    const name = Buffer.from(o.symbol.split(" ∷ ").slice(0, -1).map(Number)).toString();
    const at = o.code === "0" ? "caller " + o.pc :
      (name ? "`" + name + "` in " : "") + "body " + o.code + " instruction " + o.pc;
    const obs = (value: string) => `(${o.route}, (${o.code}, ${o.pc}, ${o.symbol}), finished (${value}))`;
    const vars = q.inputs.map(i => i.variable).join(" ");
    const params = q.inputs.map(i => `(${i.variable} : ${i.bound ? "ℕ" : "Bool"})`).join(" ");
    const bounded = q.inputs.filter(i => i.bound);
    const bounds = bounded.map(i => `${i.variable} < ${i.bound} → `).join("");
    const hs = bounded.map(i => "h" + i.variable);
    let match: Formula | undefined;
    let raw: string, goal: string, meaning: string, stop = "", simplify = "";
    if (o.outcome === "thrown") {
      if (block.some(b => b?.value !== o.value)) return gap("Throws depend on the input");
      const error = o.value.replaceAll("Rattle.base.specs.", "");
      const method = /^\(method_error \(((?:\d+ ∷ )+)\[\]\) \((.+) ∷ \[\]\)\)$/.exec(error);
      if (method) {
        const callee = Buffer.from(method[1]!.split(" ∷ ").slice(0, -1).map(Number)).toString();
        const args = method[2]!.split(" ∷ ");
        const ix = args.map(v => q.inputs.findIndex(i => i.ctor + " " + i.variable === v));
        if (ix.includes(-1) || !/^[a-zA-Z_]+$/.test(callee)) return gap("Unrecognized MethodError at " + at);
        stop = "MethodError";
        meaning = stop + " for " + callee + "(" + ix.map(j => "xyz"[j]).join(", ") + ") at " + at;
        raw = goal = obs('thrown (method_error (bytes "' + callee + '") [ ' + args.join(", ") + ' ])');
      } else {
        if (!/^(unsupported|\(refused \d+\))$/.test(error)) return gap("Other throw at " + at);
        raw = goal = obs("thrown " + error);
        stop = error === "unsupported" ? error : "R" + error.match(/\d+/)![0];
        meaning = stop + " at " + at;
      }
    } else if (q.cases) {
      // Infer a complete truth table. Translate a few common results
      // into a description of the positions. The proof checks all arms.
      const values = block.map(b => b!.value.replace("Rattle.base.specs.nothing", "nothing"));
      if (!values.every(v => /^(nothing|\(int [12]\))$/.test(v))) return gap("Expected a position or nothing");
      const [ff, ft, tf, tt] = values;
      raw = goal = obs(`ok (cond a (cond b ${tt} ${tf}) (cond b ${ft} ${ff}))`);
      const answers = values.map(v => v.match(/[12]/)?.[0] ?? "nothing").join(", ");
      meaning = answers === "1, 1, 2, nothing" ? "first false position, or nothing" :
        answers === "2, 1, 2, nothing" ? "last false position, or nothing" :
        "for FF, FT, TF, TT respectively, " + answers;
    } else {
      const f = fs.find((f, j) => q.signature === f.signature && observations[count + j]?.value === o.value);
      if (!f) return gap("Returned value outside the formula vocabulary");
      const result = (e: string) => obs(`ok (${f.ctor} (${e}))`);
      match = f;
      raw = result(f.raw);
      goal = result(f.simple);
      meaning = f.meaning;
      if (raw !== goal) {
        proof += `
simplify${id} : ${params} → ${bounds}(${f.raw}) ≡ (${f.simple})
simplify${id} ${vars} ${hs.join(" ")} = grind${hs.length ? " (" + hs.join(", ") + ")" : ""}
`;
        simplify = ` ∙ ap (λ v. ${result("v")}) (simplify${id} ${vars} ${hs.join(" ")})`;
      }
    }
    proof += `
raw${id} : ${params} → observe image ${q.call} ≡ ${raw}
unfolding compute${q.cases ? " Rattle.eval.specs.Unheld.readHeads" : ""}
${(q.cases ?? [{ args: vars }]).map(c => `raw${id} ${c.args} = refl`).join("\n")}

pub ${id} : ${params} → ${bounds}observe base_process ${q.call} ≡
  ${goal}
${id} ${vars} ${hs.join(" ")} = lift ${q.call}
  ${goal} (raw${id} ${vars}${simplify})
`;
    return { ...q, id, match, route: o.route, meaning, stop };
  });
  return { proof, table };
}
