/** bun features.ts BLOCKED.json [--names] : the blockers as features of the language and of the runtime, in the order that frees programs soonest.
 *  What Base writes in Julia (its functions, and types such as Dict or Complex) is one group, `Base`: it comes with Base's own source. */
import { readFileSync, writeFileSync } from "node:fs";
const blocked: [string, string[]][] = JSON.parse(readFileSync(process.argv[2]!, "utf8"));
const G: [string, RegExp][] = [
  ["keyword arguments and NamedTuple", /^form: keywords|NamedTuple|with keywords$|destructuring by name/],
  ["matrices and arrays of more dimensions", /^value: (Matrix|Array)|^form: (typed )?matrix literal|array literal|hvcat|hvncat|typed_[hv]cat|^name: hcat|over a grid/],
  ["vectors: Vector{T}, indexing, assignment to an index", /^value: (Vector|GenericMemory|UndefInitializer|OneTo|SubArray)|Base\.vect|^name: (Vector|vcat|Memory)|assignment to an index/],
  ["types with parameters: as values, in signatures and fields, where", /type with parameters|with parameters|where|^value: Type|type alias/],
  ["comprehensions and generators", /comprehension|^form: generator|Generator/],
  ["dot calls (broadcasting)", /dot call|dotted|broadcast|Broadcast|macro @\.|@__dot__/],
  ["Float32 and Float16", /Float32|Float16/],
  ["BigInt and BigFloat (GMP, MPFR)", /BigInt|BigFloat|^name: big$|big_str|setprecision|precision/],
  ["tasks, channels and locks", /Task|Channel|@async|@task|@lock|ReentrantLock|schedule|fetch|yield|^name: (put!|take!|wait|isready|current_task|Threads|Condition|Event|bind|istask|lock|unlock|Timer|asyncmap)/],
  ["regular expressions (PCRE)", /Regex|@r_str|@s_str|SubstitutionString/],
  ["Expr, quote and macros written by the program", /Expr|quote|QuoteNode|macro definition|macroexpand|@eval|Meta\.|^name: (eval|gensym|esc|Expr)$/],
  ["atomics", /atomic/i],
  ["try", /^form: (try|finally|else of try)/],
  ["modules and using", /^form: (module|using|import|export|public)/],
  ["files, processes and the system", /^name: (rm|open|touch|mkdir|mktemp|mktempdir|mkpath|cp|mv|stat|isfile|isdir|ispath|cd|pwd|readdir|chmod|chown|filesize|symlink|readlink|run|ENV|homedir|tempdir|tempname|walkdir|realpath|time|sleep|pipeline|readlines|eachline|readline|read|write|close|islink|hardlink)$|^value: (IOStream|Cmd|TTY|DevNull)|macro @cmd|@time|@elapsed/],
  ["other macros of Base", /^form: macro/],
  ["other forms of the language", /^form:/],
];
const of = (b: string) => G.find(([, r]) => r.test(b))?.[0] ?? "Base";
const per = new Map<string, Map<string, number>>(), sets = blocked.map(([id, bs]) => { const s = new Set<string>(); for (const b of bs) { const g = of(b); s.add(g); const m = per.get(g) ?? new Map(); m.set(b, (m.get(b) ?? 0) + 1); per.set(g, m); } return [id, s] as const; });
const features = [...new Set(sets.flatMap(([, s]) => [...s]))];
const order = (free: Set<string>) => {
  let left = sets.map(([, s]) => new Set([...s].filter(g => !free.has(g)))); const out: [string, number, number][] = []; let done = left.filter(s => !s.size).length; const start = done;
  for (const _ of features) { // a program with k features left gives each 1/k^2 : those nearly free count most
    const score = new Map<string, number>(); for (const s of left) for (const g of s) score.set(g, (score.get(g) ?? 0) + 1 / s.size ** 2);
    const best = [...score].sort((a, b) => b[1] - a[1])[0]; if (!best) break;
    left.forEach(s => s.delete(best[0])); const now = left.filter(s => !s.size).length; out.push([best[0], now - done, now]); done = now;
  }
  return { start, out };
};
const need = (g: string) => sets.filter(([, s]) => s.has(g)).length, alone = (g: string) => sets.filter(([, s]) => s.size === 1 && s.has(g)).length;
const show = (free: Set<string>, title: string) => { const { start, out } = order(free); console.log(`\n${title}: ${start} of ${sets.length} free at the start`); out.forEach(([g, n, total], i) => console.log(`${i + 1}\t${g}\tneeded by ${need(g)}\talone ${alone(g)}\tfrees ${n}\ttotal ${total}`)); return out; };
show(new Set(), "Everything"); show(new Set(["Base"]), "If what Base writes in Julia comes from its source");
if (process.argv[3] === "--names") for (const [g, m] of per) console.log("\n" + g + ": " + [...m].sort((a, b) => b[1] - a[1]).slice(0, 26).map(([b, n]) => b + " " + n).join("; "));
