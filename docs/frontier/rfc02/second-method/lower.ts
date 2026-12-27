// Feed the scalar writer from the observed frame, without walking the
// instructions again. Use the existing word compiler on numeric expressions.
import { bodies, world } from "../emit/tools/image";
import { compile } from "../emit/tools/call";
import { compileRows, table } from "../emit/tools/write";
import { paths, type Cell, type Path } from "../emit/tools/paths";
import { terms } from "../plain-rattle/tools/plain";
import type { Facts } from "./derive";
import { read } from "./stage";

export function lower(f: Facts, from: string) {
  if (from !== "basis.ProgramsImage") throw Error("table fixes basis.ProgramsImage");
  const m = bodies.find(m => m.event === f.event && m.decl === f.decl);
  if (!m?.tag || !m.method || f.world !== world) throw Error("no installed frame for " + f.decl);
  const crate = "derived_" + m.tag.toLowerCase();
  if (hasLoop(m.code)) return packagePaths(compileRows(m, paths(m), crate), crate);
  if (m.code.length !== f.values.length || m.slots !== f.slots.length ||
      f.slots.join() !== ["fn " + f.tag, ...f.vals].join() || f.args.some(a => a.op !== "int"))
    throw Error("expected unchanged integer argument slots");
  const tags = new Map([...read("../stackless/src/names.rt").matchAll(/ghost (\w+) = \{ B\.((?:fn|intr) \d+) \};/g)]
    .map(t => [t[2]!, t[1]!]));
  const names = f.args.map(a => a.key);
  function word(spec: string) {
    const tag = tags.get(spec);
    const [kind, arg] = terms(spec);
    const value = kind === "int" ? "Int" : kind === "bool" ? "Bool" : undefined;
    if (!tag && (!value || !arg)) throw Error("no Word for " + spec);
    const rt = tag ? "Word::" + tag : `Word::${value}(${compile(arg!, names)})`;
    return { kind: "expression" as const, spec, rt };
  }
  const inputs = new Map<string, Cell>(), writes = new Map<string, Cell>();
  names.forEach((x,i) => inputs.set(x, { place: "sl", index: i+1, value: { kind: "int", rt: x, spec: x } }));
  f.values.forEach((v,i) => {
    if (v !== null) writes.set("vs" + i, { place: "vs", index: i, value: word(v) });
  });
  const path: Path = { inputs, writes, guards: [], start: 1, end: f.pc, moves: f.moves,
    reserve: f.moves + 1, back: word(f.result) };
  return packagePaths(compileRows(m, [path], crate), crate);
}

export function hasLoop(code: string[]) {
  return code.some((s,i) => Number(/^goto(?:ifnot .*)? (\d+)$/.exec(s)?.[1]) <= i+1);
}

function packagePaths(row: ReturnType<typeof compileRows>, crate: string) {
  return { crate, name: row.name, files: {
    ["src/rows/" + row.id + ".rt"]: row.code, "src/rows.rt": table([row]),
    ["specs/" + row.name + ".antt"]: row.specText,
    ["proofs/" + row.name + ".antt"]: row.proof,
  }};
}
