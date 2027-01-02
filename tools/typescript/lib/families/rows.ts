// The table of #4597: what each law says, under which condition, and what the generator couldn't do, with the reason.
import { type Kind, type Law, constant } from "./evaluate";
import type { Made } from "./generate";
import { vW } from "./terms";

const count = ["no", "one", "two", "three"];
const plural: Record<Kind, [string, string]> = { T: ["integer of any type", "integers of one type"], int64: ["`Int64`", "`Int64`s"], bool: ["`Bool`", "`Bool`s"], chr: ["`Char`", "`Char`s"], type: ["an integer type `T`", ""], missing: ["`missing`", "`missing`s"], core: ["the module `Core`", ""], ifelse: ["`:ifelse`", ""] };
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

export function tableText(made: Made[], joined: Law[], failed: Failed[], cast: { d: number; e: number }): { text: string; laws: number } {
  const halves = new Set(joined.map(l => `${l.m.f}(${l.m.args.join()})`));
  const rows = new Map<string, { fs: string[]; args: string; needs: Set<string>; result: string; e: number; names: string[]; file: string }>();
  const add = (l: Law, needs: string[]) => {
    const args = argumentsW(l.m.args, l.m.only), result = vW(l.result), key = [l.file, args, result, needs.join()].join("|");
    const r = rows.get(key) ?? { fs: [], args, needs: new Set(needs), result, e: 0, names: [], file: l.file };
    r.fs.push(l.m.f); r.names.push(l.m.id); r.e = Math.max(r.e, l.e); rows.set(key, r);
  };
  const names = (m: Made) => [...new Set(m.code.code.flatMap(s => s.split(" ").filter(w => /^\.\S/.test(w)).map(w => w.slice(1))))].sort();
  for (const l of joined) add(l, [...new Set(made.filter(m => m.law.m.f === l.m.f && m.law.m.only).flatMap(names))].sort());
  for (const m of made) if (!(m.law.m.only && halves.has(`${m.law.m.f}(${m.law.m.args.join()})`))) add(m.law, names(m));
  const laws = [...rows.values()].reduce((n, r) => n + r.fs.length, 0) + 1;
  const files = [...new Set([...rows.values()].map(r => r.file))];
  const line = (r: { fs: string[]; args: string; needs: Set<string>; result: string; e: number }) =>
    `| ${cell(ticks(r.fs))} | ${r.args} | ${r.needs.size ? cell(ticks([...r.needs])) + (r.needs.size > 1 ? " are" : " is") + " Base's" : ""} | ${cell(r.result)}, within ${r.e} turns | nothing |`;
  const head = ["| Method | Arguments | It holds if | Result | What remains |", "|---|---|---|---|---|"];
  return { laws, text: `<!-- Written by tools/typescript/src/families.ts; don't edit. -->
# What is proved about Base's methods

Each row is a law: what the method returns for **every** argument of these types. An integer type is any of Julia's ten, \`Int8\` to \`UInt128\`.
\`x\`, \`y\` and \`z\` are the arguments in order, and the arithmetic in the column "Result" is that of whole numbers, without overflow; "wrapped" says that the result is then taken modulo 2^width, into the type's range.

- **It holds if** names the functions that the method calls. The theorem \`NAME-body\` holds in every process in which they still mean what they mean in Base. The theorem \`NAME\` has no condition left: it is about one process, written out in \`Warm\`: Base's names as the prelude leaves them, and the types of the calls' arguments in the type store. That a running program gets to this process is not proved.
- **Within N turns**: so many steps of the evaluator are enough, and no more than a few nested calls.
- Every row is also asked of Julia ${"1.14.0-rc2"}, on edge values of every type: \`bun tools/typescript/src/families.ts julia > check.jl\`, then \`julia-1.14 check.jl\`.

The ${laws} laws are in \`lemmas/Family*.antt\`, under the names that the lists after each table give.
${files.map(f => `\n## \`${f}\`\n\n${head.join("\n")}\n${[...rows.values()].filter(r => r.file === f).map(line).join("\n")}\n\nTheorems: ${[...rows.values()].filter(r => r.file === f).flatMap(r => r.names).map(n => `\`${n}\``).join(", ")}.\n`).join("")}
## \`FamilyCasts\`

${head.join("\n")}
| \`%\` | an integer of any type, and any integer type \`T\` | | \`x\` wrapped into \`T\`, within ${cast.e} turns | nothing |

Theorem: \`cast\`, over all 100 pairs of types.

## Not done

| Method | Arguments | Why |
|---|---|---|
${failed.map(f => `| ${cell(`\`${f.f}\``)} | ${argumentsW(f.args)} | ${cell(f.kind)}: \`${cell(f.what)}\` |`).join("\n")}
` };
}
