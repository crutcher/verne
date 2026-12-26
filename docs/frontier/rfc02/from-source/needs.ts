// Which obstacles does each refused program hold, beyond the first at which it stops?
// `needs.ts` reads the programs' text only: a rough guide, and it runs nothing.
// `needs.ts --splat` writes each `Union{x...}` out, checks that Julia still prints the
// same, and reports where Verne stops next. It needs VERNE and JULIA, as run.ts does.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspect, reference } from "./run.ts";

const here = import.meta.dir;
const rows = readFileSync(join(here, "table.tsv"), "utf8").trimEnd().split("\n").slice(1).map(l => l.split("\t"));
const source = (r: string[]) => readFileSync(join(here, "programs", r[6]), "utf8");

// The integer intrinsics are all that aren't in this list of what eval had at 814fab0cf.
// `bitcast` was there for floats alone, and the programs use it on integers and characters.
const had = new Set(("add_float sub_float mul_float div_float neg_float abs_float copysign_float sqrt_llvm ceil_llvm " +
  "floor_llvm trunc_llvm rint_llvm fma_float muladd_float fptosi sitofp have_fma eq_float ne_float lt_float le_float").split(" "));
const obstacles: [string, (s: string) => boolean][] = [
  ["struct or abstract type with parameters", s => /^\s*(mutable\s+)?struct \w+\{|^\s*abstract type \w+\{/m.test(s)],
  ["integer intrinsics", s => [...s.matchAll(/Core\.Intrinsics\.(\w+)/g)].some(m => !had.has(m[1]))],
  ["Union{x...}", s => /\.\.\.\}/.test(s)],
  ["f(::Type{T}) where T", s => /::Type\{\s*(<:|[A-Z]\w?\s*[},])/.test(s)],
  ["fields of a type (T.super)", s => /\.(body|name|super|parameters|flags|types|layout|instance|mutable)\b/.test(s)],
  ["@eval and quoted code", s => /@eval|\bquote\b|:\(|Expr\(/.test(s)],
  ["Float32 and Float16", s => /\d\.\d*f\d|Float32|Float16/.test(s)],
  ["foreign calls", s => /ccall|foreigncall/.test(s)],
  ["other macros", s => /@irrational|@static|@deprecate|@generated/.test(s)],
  ["Core.ifelse", s => /Core\.ifelse/.test(s)],
  ["range types by name", s => /AbstractUnitRange|OrdinalRange|\bStepRange|\bLinRange|AbstractOneTo/.test(s)],
  ["Vararg", s => /Vararg/.test(s)],
  ["NamedTuple", s => /NamedTuple/.test(s)],
  ["Ptr and Cstring", s => /\bPtr\b|\bCstring\b|\bpointer\(/.test(s)],
  ["keyword parameters", s => /^(@\w+ )?(function )?[\w.!:]+\([^()]*;[^)]*\w+(::[\w{}, ]+)?\s*=/m.test(s)],
  ["arrays", s => /Vector\{|^const \w+\s*=\s*\[/m.test(s)],
  ["const A{T} = ...", s => /^const \w+\{/m.test(s)],
];

function scan() {
  const need: Set<string>[] = [];
  let flagged = 0, none = 0;
  for (const r of rows) {
    const text = source(r).split("\n").filter(l => !l.startsWith("#")).join("\n");
    const found = new Set(obstacles.filter(([, test]) => test(text)).map(([name]) => name));
    if (r[2] === "yes") { if (found.size) flagged++; }
    else if (found.size) need.push(found);
    else none++;
  }
  console.log(`${need.length} refused programs hold one of these, ${none} hold none; ${flagged} of the matches are flagged by mistake`);
  console.log("obstacle\tprograms\tthe only one in");
  for (const [name] of obstacles) {
    const all = need.filter(f => f.has(name));
    console.log([name, all.length, all.filter(f => f.size === 1).length].join("\t"));
  }
  const free = (gone: Set<string>) => need.filter(f => [...f].every(x => gone.has(x))).length;
  const gone = new Set<string>();
  console.log("\nremoved, one or two at a time, by most programs freed each\tfreed in all");
  while (gone.size < obstacles.length) {
    let best: string[] = [], gain = -1;
    for (const [a] of obstacles) for (const [b] of obstacles) {
      if (gone.has(a) || gone.has(b) || a > b) continue;
      const g = (free(new Set([...gone, a, b])) - free(gone)) / (a === b ? 1 : 2);
      if (g > gain) { gain = g; best = a === b ? [a] : [a, b]; }
    }
    best.forEach(x => gone.add(x));
    console.log(best.join(" + ") + "\t" + free(gone));
  }
}

function splat() {
  const s32 = "Int8, Int16, Int32", u32 = "UInt8, UInt16, UInt32", s64 = s32 + ", Int64", u64 = u32 + ", UInt64";
  const s = s64 + ", Int128", u = u64 + ", UInt128";
  const members: Record<string, string> = { BitSigned32: s32, BitUnsigned32: u32, BitSigned64: s64, BitUnsigned64: u64,
    BitInteger64: s64 + ", " + u64, BitSigned: s, BitUnsigned: u, BitInteger: s + ", " + u };
  const dir = mkdtempSync(join(tmpdir(), "splat-"));
  let runs = 0, n = 0;
  for (const r of rows.filter(r => r[4] === "Splat in a type application")) {
    const text = source(r).replace(/Union\{(\w+)_types\.\.\.\}/g, (m, x) => members[x] ? `Union{${members[x]}}` : m);
    const file = join(dir, r[6]);
    writeFileSync(file, text);
    const want = reference(join(here, "programs", r[6]));
    if (!reference(file).equals(want)) throw Error(r[0] + ": Julia prints something else after the change");
    const v = inspect(file);
    n++;
    if (v.ok && v.bytes.equals(want)) runs++;
    console.log(r[0] + "\t" + (v.ok ? "runs" : `${v.diagnosis}\t${text.split("\n")[Number(v.line) - 1]}`));
  }
  rmSync(dir, { recursive: true });
  console.log(`${runs} of ${n} run`);
}

if (process.argv.includes("--splat")) splat(); else scan();
