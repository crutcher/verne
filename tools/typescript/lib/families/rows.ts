// The table of #4597: what each law says, under which condition, and what the generator couldn't do, with the reason.
import { castCalls } from "./casts";
import { type Kind, type Law, type Need, constant } from "./evaluate";
import type { Made } from "./generate";
import { vW } from "./terms";

const count = ["no", "one", "two", "three"];
const plural: Record<Kind, [string, string]> = { T: ["integer of any type", "integers of one type"], int64: ["`Int64`", "`Int64`s"], bool: ["`Bool`", "`Bool`s"], chr: ["`Char`", "`Char`s"], type: ["an integer type `T`", ""], missing: ["`missing`", "`missing`s"], core: ["the module `Core`", ""], ifelse: ["`:ifelse`", ""], sizeof: ["`:sizeof`", ""] };
/** `two integers of one type`, or the kinds in order: `missing, an integer of any type`. */
export function argumentsW(args: Kind[], only?: string): string {
  const one = (k: Kind) => (k === "missing" || constant(k) ? plural[k][0] : `${k === "T" || k === "int64" ? "an" : "a"} ${plural[k][0]}`).replace("integer of any type", only ? `integer of any ${only} type` : "integer of any type");
  if (args.join() === "type,type") return "an integer type `T`, twice";
  if (args.length > 1 && args.every(k => k === args[0])) return `${count[args.length]} ${plural[args[0]!][1]}`.replace("integers", only ? `${only} integers` : "integers");
  return args.map(one).join(", ");
}
export interface Failed { f: string; args: Kind[]; kind: string; what: string }
const cell = (s: string) => s.replaceAll("|", "\\|");
const ticks = (xs: string[]) => xs.map(x => `\`${x}\``).join(", ");
/** A record's fields in words: the names that it reads, then the functions whose laws it has. */
export function needsW(needs: Need[]): string {
  const names = needs.flatMap(n => ("name" in n.of ? [n.of.name] : [])), calls = needs.flatMap(n => ("call" in n.of ? [n.of.call.replace(/^\./, "")] : []));
  const sorted = (xs: string[]) => [...new Set(xs)].sort();
  const law = (f: string) => (/^core\./i.test(f) ? `Core's \`${f.slice(5)}\`` : `\`${f}\``);
  return [names.length ? `names: ${ticks(sorted(names))}` : "", calls.length ? `laws: ${sorted(calls).map(law).join(", ")}` : ""].filter(Boolean).join("; ") || "always";
}

/** Why a law isn't proved in every program, in words. */
function unplacedW(u: Failed): string {
  if (u.kind.startsWith("a callee's law")) return `no: \`${u.what.replace(/^\./, "").replace(/, one of the two halves$/, "")}\`'s law isn't`;
  if (u.kind.startsWith("a builtin that reads")) return "no: a built-in function here reads the program's types";
  if (u.kind.startsWith("another method")) return "no: a method with `where` could apply to a type made later";
  return `no: ${u.kind}`;
}

export function tableText(made: Made[], joined: Law[], failed: Failed[], cast: { e: number }, placed: Law[], unplaced: Failed[]): { text: string; laws: number } {
  const key = (f: string, args: Kind[]) => `${f}(${args.join()})`;
  const inProgram = (l: Law) => {
    if (placed.includes(l)) return "yes";
    const why = unplaced.find(u => key(u.f, u.args) === key(l.m.f, l.m.args));
    return why ? unplacedW(why) : "no";
  };
  const halves = new Set(joined.map(l => `${l.m.f}(${l.m.args.join()})`));
  type Row = { fs: string[]; args: string; needs: string; result: string; e: number; names: string[]; file: string; runs: string };
  const rows = new Map<string, Row>();
  const add = (l: Law, of: Need[]) => {
    const args = argumentsW(l.m.args, l.m.only) + l.fits.filter(n => n.endsWith("'")).map(n => `, ${n[0]} in the range of the first one's type`).join(""), result = vW(l.result), needs = needsW(of), runs = inProgram(l), key = [l.file, args, result, needs, runs].join("|");
    const r = rows.get(key) ?? { fs: [], args, needs, result, e: 0, names: [], file: l.file, runs };
    r.fs.push(l.m.f); r.names.push(l.m.id); r.e = Math.max(r.e, l.e); rows.set(key, r);
  };
  for (const l of joined) add(l, made.filter(m => m.law.m.f === l.m.f && m.law.m.only).flatMap(m => m.run.needs));
  for (const m of made) if (!(m.law.m.only && halves.has(`${m.law.m.f}(${m.law.m.args.join()})`))) add(m.law, m.run.needs);
  const laws = [...rows.values()].reduce((n, r) => n + r.fs.length, 0) + 1;
  const builtin = "no: it reads the program's types";
  const files = [...new Set([...rows.values()].map(r => r.file))];
  const line = (r: Row) =>
    `| ${cell(ticks(r.fs))} | ${r.args} | ${cell(r.needs)} | ${cell(r.result)}, with fuel ${r.e} | ${cell(r.runs)} |`;
  const head = ["| Method | Arguments | It holds if | Result | In every program |", "|---|---|---|---|---|"];
  return { laws, text: `<!-- Written by tools/typescript/src/families.ts; don't edit. -->
# What is proved about Base's methods

Each row is a law: what the method returns for **every** argument of these types. An integer type is any of Julia's ten, \`Int8\` to \`UInt128\`.
\`x\`, \`y\` and \`z\` are the arguments in order, and the arithmetic in the column "Result" is that of whole numbers, without overflow; "wrapped" says that the result is then taken modulo 2^width, into the type's range.

- **It holds if** lists all that the record \`NAME_needs\` asks of a process. The theorem \`NAME-body\` holds in every process that keeps it. "Names" must still mean what they mean in Base. "Laws" are of functions that the method calls: each has to return, for the arguments that it gets here, what its own row says, or, if it is built in or Core's, what it returns in Julia. "Always" means that there is no record. \`NAME-body\` is about the method's body once it is entered: it doesn't say that a call gets to this method.
- \`signbit\`, \`flipsign\` and \`abs\` have one method for the signed types and one for the unsigned ones. Their bodies' theorems are \`NAME_signed-body\` and \`NAME_unsigned-body\`, and the column has the conditions of both.
- **In every program**: "yes" says that the whole call is proved for programs that run, by the theorem \`NAME\` in \`lemmas/Program*.antt\`. It holds in every process that has its \`InPrograms.Here\`: the process has grown from Base (\`Running\`, which a parsed program's start has, by computation), the type store has room for the calls' types if they aren't in it yet, and the names that the law relies on are still Base's, without a method of the program's own. \`lemmas/ParsedCalls.antt\` shows that for a parsed program, with a call in a function, in a loop and at the top level.
- Where that column says "no", the theorem \`NAME\` in \`lemmas/Family*.antt\` is about the whole call in one process, written out in \`Warm\`: Base's names as the prelude leaves them, and the types of the calls' arguments in the type store. That a running program reaches it isn't proved. \`NAME-body\` holds in programs all the same.
- **With fuel N**: the evaluator returns the result if it has N or more of its fuel left. That isn't the number of steps: a function that is called may use all that is left, and its caller then goes on as if it had used one. A few nested calls are enough.
- Every row is also asked of Julia ${"1.14.0-rc2"}, on edge values of every type: \`bun tools/typescript/src/families.ts julia > check.jl\`, then \`julia-1.14 check.jl\`.

The ${laws} laws are in \`lemmas/Family*.antt\`, under the names that the lists after each table give.
${files.map(f => `\n## \`${f}\`\n\n${head.join("\n")}\n${[...rows.values()].filter(r => r.file === f).map(line).join("\n")}\n\nTheorems: ${[...rows.values()].filter(r => r.file === f).flatMap(r => r.names).map(n => `\`${n}\``).join(", ")}.\n`).join("")}
## \`FamilyCasts\`

${head.join("\n")}
| \`%\` | an integer of any type, and any integer type \`T\` | names: \`T\`, and one of ${ticks(castCalls)}, by the two types; laws: the same one. Always, if \`x\` is a \`T\` | \`x\` wrapped into \`T\`, with fuel ${cast.e} | no: an argument that is a type |

Theorem: \`cast\`, over all 100 pairs of types. Its bodies' theorems are \`cast-body\`, with the record \`cast_needs\`, and \`same-body\`.

## \`FamilyTypes\`

A type, and conversions from one type to another.

${head.join("\n")}
| \`typeof\` | an integer of any type | always | its type, with fuel 0 | ${builtin} |
| \`isa\` | an integer of any type, and any integer type \`T\` | always | whether x's type is \`T\`, with fuel 0 | ${builtin} |
| Core's \`typeassert\` | an integer of any type, and its type | always | x, with fuel 0 | ${builtin} |
| \`convert\` | any integer type \`T\`, and an integer of any type that is in \`T\`'s range | always | x as a \`T\`, with fuel 0 | ${builtin} |
| \`Integer\` | an integer of any type | always | x, with fuel 0 | ${builtin} |
| \`T\`, any integer type | an integer of any type that is in \`T\`'s range | always | x as a \`T\`, with fuel 0 | yes |
| \`rem\` | an integer of any type, and the \`Int64\` 2 | always | x's remainder by 2, with x's sign, in x's type, or if that has fewer than 64 bits in \`Int64\`, or \`UInt64\` for an unsigned one, with fuel 0 | yes |
| Core's \`sizeof\` | an integer of any type | always | its width in bytes, with fuel 0 | ${builtin} |

These functions are built in, so a call of one enters no method. Theorems: \`typeof-is\`, \`isa-is\`, \`asserted\`, \`convert-is\`, \`integer\`, \`made\`, \`rem-two\`, \`bytes-of\`. They are counted with the built-in functions' laws and not among the ${laws} above.

## Not done

"No lowered code" says that Verne itself refuses the call, so that there is no method to read.

| Method | Arguments | Why |
|---|---|---|
${failed.map(f => `| ${cell(`\`${f.f}\``)} | ${argumentsW(f.args)} | ${cell(f.kind)}: \`${cell(f.what)}\` |`).join("\n")}
` };
}
