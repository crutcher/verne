// Load emit.ts's data declarations into the packer. Only constructors,
// records, pairs, lists, numbers and references occur here. We never parse
// the definition of verdict or compile any part of the search. The shared
// core file supplies all functions, the step and constructor declarations.
// This reader is unproved. Compare its output with the packer's output
// on an AnTT standalone print before timing it on new data.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const paths = new Map<string, string>();
for (const [mod, names] of Object.entries({
  "machine.Core": "atKey textEq putOp",
  "ops": "addN subN mulN divN modN powN maxN minN xorN andN orN logN cmpN",
  "melted.Tree": "known nat any reg",
  "melted.Residual": "leave jump down arith scan unpair unnum",
  "melted.Checker": "both stop edge cite scanned decide",
  "melted.Rules": "saved premise via",
  "std.Option": "none some",
  "std.List.Defs": "[]",
})) for (const n of names.split(" ")) paths.set(n, mod + "." + n);

function declarations(file: string, prefix: string) {
  const out: string[] = [];
  const known = new Set<string>();
  function ref(x: string): string {
    if (known.has(x)) return '"' + prefix + "." + x + '"';
    if (paths.has(x)) return '"' + paths.get(x) + '"';
    if (/^C\.\w+$/.test(x)) return '"machine.Core.' + x.slice(2) + '"';
    if (/^T\.(pair|clos|lit)$/.test(x)) return '"melted.Tree.' + x.slice(2) + '"';
    if (/^Step\.step·[0-9]+$/.test(x)) return '"speed.' + x + '"';
    if (/^\d+$/.test(x)) return "\\nat " + x;
    throw Error("unexpected symbol " + x);
  }
  const input = readFileSync(file, "utf8");
  for (const decl of input.split(/^abbrev (?:pub )?/m).slice(1)) {
    const [spec, body] = decl.trim().split(/\n(.+)$/s);
    const [id, type] = spec!.split(" : ");
    if (!id || known.has(id) || !body?.startsWith(id + " = ")) throw Error("bad declaration " + id);
    if (id === "answer") {
      if (body !== "answer = cond (verdict step quiet program witness) 1 0") throw Error("unexpected entry");
      continue;
    }
    const xs = body.slice(id.length + 3).match(/[(){},;=∷]|[^\s(){},;=∷]+/gu)!;
    let at = 0;
    const take = (x: string) => {
      if (xs[at++] !== x) throw Error(id + " expected " + x + " near " + at);
    };
    // Print data in the same order as the standalone printer. Avoid
    // recursing down long lists of answers or blocks.
    const arg = (s: string) => s.startsWith("record {") || !s.includes(" ") ? s : "(" + s + ")";
    function expr(): string {
      const cells: string[] = [];
      for (;;) {
        const parts: string[] = [];
        while (at < xs.length && ![")", "}", ",", ";", "∷"].includes(xs[at]!)) {
          const t = xs[at++]!;
          let s: string;
          if (t === "(") {
            s = expr();
            if (xs[at] === ",") {
              at++;
              s = "record {0 = " + s + "; 1 = " + expr() + "}";
            }
            take(")");
          } else if (t === "record") {
            take("{");
            const fields: string[] = [];
            do {
              const key = xs[at++]!;
              take("=");
              fields.push(key + " = " + expr());
              if (xs[at] !== ";") break;
              at++;
            } while (true);
            take("}");
            s = "record {" + fields.join("; ") + "}";
          } else s = ref(t);
          parts.push(parts.length ? arg(s) : s);
        }
        if (!parts.length) throw Error(id + " missing expression");
        const current = parts.join(" ");
        if (xs[at] !== "∷") {
          if (!cells.length) return current;
          return cells.join("(") + arg(current) + ")".repeat(cells.length - 1);
        }
        cells.push('"std.List.Defs.◌∷◌" ' + arg(current) + " ");
        at++;
      }
    }
    const value = expr();
    if (at !== xs.length) throw Error(id + " trailing input");
    const name = '"' + prefix + "." + id + '"';
    out.push(name + " : " + type + "\n" + name + " = " + value);
    known.add(id);
  }
  const result = '"' + prefix + '.answer"';
  out.push(result + ' : "Prim.Native.Nat.ℕ"\n' + result + ' = "std.Bool.cond" {0} "Prim.Native.Nat.ℕ" ' +
    '("melted.Checker.verdict" "speed.Step.step" ' + ref("quiet") + " " + ref("program") + " " + ref("witness") + ') (\\nat 1) (\\nat 0)');
  return out.join("\n\n") + "\n";
}

const work = process.env.EVAL_WORK;
if (!work) throw Error("set EVAL_WORK");
const { pack } = await import(resolve(work, "melt-runner/pack.ts"));
const [shared, ...names] = process.argv.slice(2);
if (!shared || !names.length) throw Error("usage: bun data.ts SHARED_PRINT M0 M1 ...");
for (const name of names) {
  if (!/^M\d+$/.test(name)) throw Error(name);
  const prefix = "speed." + name;
  const target = work + "/" + name + ".data";
  writeFileSync(target, declarations(work + "/melt-proof-real/speed/src/" + name + ".antt", prefix));
  pack(target, prefix + ".answer", target + ".bin", shared);
}
