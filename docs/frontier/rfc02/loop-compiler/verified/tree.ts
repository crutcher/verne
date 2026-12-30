// The same typed expression is read twice. The evaluator check also
// compares the first reading with the independently certified paths.
import { analyse } from "../native/compile";

type Kind = "Bool" | "Int";
const signatures = {
  add: ["Int", "Int"], sub: ["Int", "Int"], mul: ["Int", "Int"],
  band: ["Int", "Int"], bor: ["Int", "Int"], rem: ["Int", "Int"], quot: ["Int", "Int"],
  equal: ["Int", "Bool"], less: ["Int", "Bool"], no_quotient: ["Int", "Bool"],
  bool_equal: ["Bool", "Bool"],
  shl: ["Int", "Int"], sshr: ["Int", "Int"], ushr: ["Int", "Int"],
} as const;
type Op = keyof typeof signatures;
type Expr = { kind: Kind } & (
  | { input: number } | { literal: string }
  | { op: Op; left: Expr; right: Expr }
);
export type Tree =
  | { test: Expr; yes: Tree; no: Tree }
  | { pc: number; error: boolean }
  | { tag: number; words: Expr[]; fuel: number; steps: number };

function binary(op: Op, left: Expr, right: Expr): Expr {
  const [input, kind] = signatures[op];
  if (left.kind !== input || right.kind !== input) throw Error("wrong arguments to " + op);
  return { kind, op, left, right };
}

const operators: Record<string, Op> = {
  "+": "add", "-": "sub", "*": "mul", "&": "band", "|": "bor", "<": "less",
  "==": "equal", "%": "rem", div: "quot",
  "<<": "shl", ">>": "sshr", ">>>": "ushr",
};

export function tree(listing: string) {
  const { head, live, routes } = analyse(listing);
  const keys = [...live.keys()].sort((a, b) => a - b);
  const kinds = keys.map(key => live.get(key)!.kind as Kind);
  if (keys.length < 2) throw Error("expected a tuple of live inputs");
  const code = ["", ...listing.trimEnd().split("\n")];
  const vars = new Map<string, Expr>();
  keys.forEach((key, input) => vars.set("in" + key, { input, kind: kinds[input]! }));
  function read(name: string): Expr {
    if (name === "true" || name === "false") return { kind: "Bool", literal: name };
    if (name.endsWith("u64")) return { kind: "Int", literal: String(BigInt(name.slice(0, -3))) };
    const x = vars.get(name);
    if (!x) throw Error("missing input " + name);
    return x;
  }

  // Treat a partial primitive as two operations. Test whether it
  // throws before using its numerical result, even on a dead write.
  function follow(tags: number[], start: number): Tree {
    const tag = tags[0]!;
    const route = routes[tag]!;
    for (let j = start; j < route.code.length; j++) {
      const s = route.code[j]!;
      if (s.op) {
        const a = read(s.left!), b = read(s.right!);
        const op = s.boolEq ? "bool_equal" : operators[s.op];
        vars.set("v" + s.pc, s.op === ">" ? binary("less", b, a) : binary(op!, a, b));
        if (op === "quot" || op === "rem") {
          const test = op === "quot" ? binary("no_quotient", a, b) : binary("equal", b, { kind: "Int", literal: "0" });
          return { test, yes: { pc: s.pc, error: true }, no: follow(tags, j + 1) };
        }
      }
      if (s.test) {
        const test = read(s.test);
        if (test.kind !== "Bool") throw Error("non-boolean branch");
        const prefix = new Map(vars);
        const side = (take: boolean): Tree => {
          vars.clear();
          for (const [key, expr] of prefix) vars.set(key, expr);
          const arm = tags.filter(t => routes[t]!.code[j]!.yes === take);
          if (arm.length) return follow(arm, j + 1);
          const pc = take ? s.pc + 1 : Number(/^goto #(\d+)/.exec(code[s.pc]!)![1]);
          return { pc, error: false };
        };
        return { test, yes: side(true), no: side(false) };
      }
    }
    if (tags.length !== 1 || route.fuel !== route.need) throw Error("ambiguous or unsupported path");
    const words = keys.map((k, j) => {
      const word = read(route.output.get(k)?.name ?? "in" + k);
      if (word.kind !== kinds[j]) throw Error("backedge changes kind");
      return word;
    });
    return { tag, words, fuel: route.fuel, steps: route.steps };
  }
  const root = follow(routes.map((_, id) => id), 0);
  return { root, head, kinds, keys, routes: routes.length };
}

export function meaning(e: Expr): string {
  if ("input" in e) return "x." + e.input;
  if ("literal" in e) return e.literal;
  const a = meaning(e.left), b = meaning(e.right);
  if (e.op === "bool_equal") return `(eqb (cond ${a} 1 0) (cond ${b} 1 0))`;
  return `(${e.op === "equal" ? "eqb" : "i." + e.op} ${a} ${b})`;
}

function rattle(e: Expr): string {
  if ("input" in e) return "x." + e.input;
  if ("literal" in e) return e.literal + (e.kind === "Int" ? "u64" : "");
  return `words::${e.op}(${rattle(e.left)}, ${rattle(e.right)})`;
}

export function row(t: Tree, native: boolean, indent = "    "): string {
  const read = native ? rattle : meaning;
  if ("test" in t) {
    const pad = indent + (native ? "    " : "  ");
    const a = row(t.yes, native, pad), b = row(t.no, native, pad);
    if (native) return `if ${read(t.test)} {\n${pad}${a}\n${indent}} else {\n${pad}${b}\n${indent}}`;
    return `(cond ${read(t.test)}\n${pad}${a}\n${pad}${b})`;
  }
  if ("pc" in t) return `(false, ${t.pc}, x, 0, 0, ${t.error})`;
  return `(true, ${t.tag}, (${t.words.map(read).join(", ")}), ${t.fuel}, ${t.steps}, false)`;
}

export type Job = { id: string; t: ReturnType<typeof tree>; ws: string };
