// Some arithmetic proofs need paths only up to a stated cut. Keep the
// continuation quantified over its postcondition and both caller sites.
import { args, id, job, number } from "./input";
import { ask, query, questions } from "./checker";
import { fail, items, lit, nice, shape, show, type T } from "./terms";

const args0 = args.map(a => a.name);
const value = (v: T) => v.op === "bits" && shape(v.args[0]!) === "named(16,empty)"
  ? "i " + show(nice(v.args[1]!), true) : show(nice(v));

export function prefixes() {
  if (args.some(a => a.kind !== "word")) fail("callee cuts require word arguments");
  return routes() + (job.errors ? throws() : "");
}
// One function with no back edge. Each successful path gets its own lemma.
// At a named callee use a fresh word and require a proof of that return.
// Stop at effects. Prefixes ending at the designated cuts are reusable.
function routes() {
  const stop = job.calls ?? [];
  const ids = stop.map(id);
  const cut = job.cuts ? `[ ${job.cuts.join(", ")} ]` : "[]";
  const numbers = args0.join(" "), actual = `${number} [ ${args0.map(a => "i " + a).join(", ")} ]`;
  let out = `mod _ (${numbers} : ℕ) where\n`;
  function path(state: string, name: string, depth: number, fresh: string[], facts: string[], steps: string[]) {
    const extra = fresh.length ? ` (${fresh.join(" ")} : ℕ)` : "";
    const xs = fresh.join(" ");
    const given = facts.map((_, i) => "h" + i).join(" ");
    const head = `path_${name}`;
    const def = (t: string, body: string) => {
      out += `\n  pub ${head} :${extra}${extra ? " →" : ""} ${facts.map(f => f + " → ").join("")}${t}\n  ${head} ${xs} ${given} = ${body}\n`;
    };
    const proof = (p: string, end: string) => steps.map(s => s.replaceAll("@", p)).join("\n    ") + end + ")".repeat(steps.length);
    const h = "h" + facts.length;
    let skip = 0;
    for (;;) {
      if (questions > 240 || steps.length > 120) fail("too many paths or pauses before the selected cuts");
      const fs = ids.length ? `[ ${ids.join(", ")} ]` : "[]";
      const [n, hit, d] = query(`abbrev question : (p : Site) (${numbers} ${xs} : ℕ) → ℕ × ℕ × Mark
question p ${numbers} ${xs} = scan (checked image.defs without_method exclusions) 650 true ${skip} ${depth} 1 ${cut} [] ${fs} (moved ${skip} (${state}))
`);
      const [x] = hit.args;
      const t = `(moved ${n} (${state}))`;
      const hop = `hop ${n} (${state}) ${t} @ refl (`;
      if (hit.op === "test") {
        if (lit(x!) !== undefined) { depth = d; skip = n + 1; continue; }
        const b = nice(x!);
        if (b.op !== "cond" || show(b.args[1]!) !== "1" || show(b.args[2]!) !== "0") fail(`unexpected Bool: ${shape(b).slice(0, 300)}`);
        for (const side of ["true", "false"]) {
          const next = `after_test ${t} ${side}`;
          path(next, name + side[0], d, fresh, [...facts, `${show(b.args[0]!)} ≡ ${side}`],
            [...steps, `hop ${n + 1} (${state}) (${next}) @ (ap (after_test ${t}) ${h}) (`]);
        }
      } else if (hit.op === "invoke") {
        const [fn, ...slots] = items(x!);
        const f = +fn!.args[0]!.args[0]!.args[0]!.op;
        const vs = `${f} [ ${slots.map(slot => value(slot.args[0]!)).join(", ")} ]`;
        const r = `result${fresh.length}`;
        path(`resumed ${t} (i ${r})`, name + "c", d, [...fresh, r], [...facts, `Callee ${vs} (i ${r})`],
          [...steps, hop, `through ${t} ${vs} (i ${r}) @ refl ${h} (`]);
      } else if (hit.op === "result") {
        const val = `(${value(x!)})`, goal = `(delivered p ${val})`;
        out += `\n  end_${name} :${extra} (p : Site) → delivered p ${val} (moved ${n + 1} (${state}))\n`;
        out += `  end_${name} ${xs} main = refl\n  end_${name} ${xs} (within w g) = refl\n`;
        def(`Returns ${actual} ${val}`, `λ p.\n    ${proof(goal, `(${n + 1}, end_${name} ${xs} p)`)}`);
      } else if (hit.op === "jump") {
        const pc = x!.op, target = `at${pc}`;
        out += `\n  abbrev pub ${target} :${extra} (p : Site) → State\n  ${target} ${xs} p = ${t}\n`;
        def(`(p : Site) (P : State → Type 0) → Reaches (${target} ${xs} p) P → Reaches (launch p ${actual}) P`,
            `λ p P rest.\n    ${proof("P", hop.replace("@", "P") + "rest)")}`);
      } else if (hit.op === "create" && job.errors) {
        // The arithmetic client covers these paths by the three closed runs.
        return;
      } else fail(`${name}: ${hit.op}`);
      return;
    }
  }
  path(`launch p ${actual}`, "s", 0, [], [], []);
  return out;
}
// Arithmetic singles out these closed cases. Let the definition count their
// moves and check the heap predicates from BaseErrors by reduction.
function throws() {
  const cases = [
    ["left_zero", "0 M", "checked_abs", 2],
    ["right_zero", "M 0", "checked_abs", 2],
    ["both_min", "M M", "both", 3],
  ] as const;
  const terms = cases.map(([, args]) => `lasts ours 160 (call ${args})`);
  const counts = items(ask(`abbrev question : List ℕ
question = [ ${terms.join(", ")} ]
`));
  return cases.map(([name, args, kind, literals], n) => {
    const k = Number(counts[n]?.op);
    if (!(0 < k && k < 160)) fail(`no ending for ${args} within 160 moves`);
    const checks = Array(literals).fill("refl").join(", ");
    return `\npub ${name} : Reaches (call ${args}) ${kind}\n${name} = (${k}, ((refl, refl, refl), ${checks}))\n`;
  }).join("");
}
