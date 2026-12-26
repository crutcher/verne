// What the generators that build trees (#746) promise of their programs, read off the trees (ported
// from tools/python/difftest_test.py's ProgramsTest, #1995). Each tree is the one `program` prints,
// seen through `watch`.
import { describe, expect, test } from "bun:test";
import { assigns, Choices, DEF_ANNOTATIONS, DEF_FORMS, DEF_HELD, DEF_RETURN_TYPES, DEF_VALUES, GENERATORS, OPERATORS, watch } from "../lib/difftest_gens/common.ts";
import { COMPARISON, Leaf, Node, oneLine, source, template, type Tree } from "../lib/jtree.ts";
import { PyRandom } from "../lib/pyrandom.ts";

const cache = new Map<string, Tree[]>();

/** The trees of `count` programs of generator `name`, seed 1. */
function trees(name: string, count = 1500): Tree[] {
  const key = `${name} ${count}`;
  const seen = cache.get(key);
  if (seen) return seen;
  const made: Tree[] = [];
  watch.tree = (t) => made.push(t);
  try {
    const rng = new PyRandom(1n);
    const g = GENERATORS[name] as (c: Choices) => bigint;
    for (let i = 0; i < count; i++) g(new Choices(null, rng));
  } finally {
    watch.tree = null;
  }
  expect(made.length).toBe(count);
  cache.set(key, made);
  return made;
}

function* nodes(tree: Tree): Generator<Node> {
  if (!(tree instanceof Node)) return;
  yield tree;
  for (const c of tree.children) yield* nodes(c);
}

const text = (t: Tree | undefined) => (t instanceof Leaf ? t.text : undefined);

/** Counts by kind, each kind starting at 0. */
function tally(kinds: string[]): { add: (kind: string, yes: boolean) => void; counts: Map<string, number> } {
  const counts = new Map(kinds.map((k) => [k, 0]));
  return { add: (kind, yes) => counts.set(kind, (counts.get(kind) ?? 0) + Number(yes)), counts };
}

/** The text of each name in a tree. */
function names(tree: Tree): Set<string> {
  if (tree instanceof Leaf) return new Set(tree.kind === "Identifier" ? [tree.text] : []);
  return new Set(tree.children.flatMap((c) => [...names(c)]));
}

/** A parameter's name, under its default, `...`, annotation and `@nospecialize(…)` (#2077). */
function parameter(tree: Tree): string {
  let t = tree;
  while (t instanceof Node) t = (t.head === "macrocall-p" ? t.children[1] : t.children[0]) as Tree;
  return t.text;
}

/** A definition's call, under its declared return type (#2085). */
function callOf(d: Node): Node {
  const sig = d.children[0] as Node;
  return (sig.head === "::-i" ? sig.children[0] : sig) as Node;
}

/**
 * Each definition's name, and its parts: each default with the parameters before it, which it can read,
 * and the body's parts with all of them.
 */
function* definitions(tree: Tree): Generator<[string, [Tree, string[]][]]> {
  for (const d of nodes(tree)) {
    if (d.head !== "function" && d.head !== "function-=") continue;
    const [name, ...params] = callOf(d).children;
    const named = params.map(parameter);
    const parts: [Tree, string[]][] = [];
    params.forEach((p, i) => {
      if (p instanceof Node && p.head === "=") parts.push([p.children[1] as Tree, named.slice(0, i)]);
    });
    for (const b of d.children.slice(1)) parts.push([b, named]);
    yield [text(name) as string, parts];
  }
}

describe("definition programs (defrun)", () => {
  test("no definition recurses", () => {
    // No call can come back to its caller, through any of the definitions of each name. Every mention of
    // a function counts, since a local can hold it (#745), but where a parameter hides it.
    for (const tree of trees("defrun")) {
      const edges = new Map<string, Set<string>>();
      for (const [name, parts] of definitions(tree)) {
        const found = edges.get(name) ?? new Set<string>();
        edges.set(name, found);
        for (const [part, params] of parts) for (const n of names(part)) if (!params.includes(n) && ["f", "g", "h"].includes(n)) found.add(n);
      }
      for (const [start, first] of edges) {
        const seen = new Set<string>();
        const todo = [...first];
        while (todo.length) {
          const x = todo.pop() as string;
          if (x === start) throw new Error(`recurses: ${oneLine(tree)}`);
          if (!seen.has(x)) {
            seen.add(x);
            todo.push(...(edges.get(x) ?? []));
          }
        }
      }
    }
  });

  test("no call of a hidden function", () => {
    // No body or default calls a function whose name one of its parameters has: it would call the
    // parameter's value.
    for (const tree of trees("defrun")) {
      for (const [, parts] of definitions(tree)) {
        for (const [part, params] of parts) {
          const called = [...nodes(part)].filter((n) => n.head === "call").map((n) => text(n.children[0]));
          expect(called.filter((n) => n !== undefined && params.includes(n)), oneLine(tree)).toEqual([]);
        }
      }
    }
  });

  test("each kind of default that #745 fixed is made", () => {
    const kinds = tally(["both parameters", "reads its own global", "assigns a parameter", "calls its own name"]);
    for (const tree of trees("defrun")) {
      for (const d of nodes(tree)) {
        if (d.head !== "function" && d.head !== "function-=") continue;
        const defaults = callOf(d).children.slice(1).filter((p): p is Node => p instanceof Node && p.head === "=");
        kinds.add("both parameters", defaults.length === 2);
        for (const p of defaults) {
          const name = parameter(p);
          const made = p.children[1];
          kinds.add("reads its own global", made instanceof Leaf && made.text === name);
          kinds.add("assigns a parameter", made instanceof Node && made.head === "block-p");
          kinds.add("calls its own name", made instanceof Node && made.head === "call" && text(made.children[0]) === name);
        }
      }
    }
    for (const [kind, count] of kinds.counts) expect(count, kind).toBeGreaterThan(10);
  });

  test("each kind of call through a local that #745 needs is made", () => {
    const kinds = tally(["in a body", "in a let", "undefined", "an argument assigns it", "own name"]);
    for (const tree of trees("defrun")) {
      for (const n of nodes(tree)) {
        if (n.head === "function" || n.head === "let") {
          const body = n.children[1] as Node;
          const made = body.children.at(-1);
          if (made instanceof Node && made.head === "call" && text(made.children[0]) === "t") {
            kinds.add(n.head === "let" ? "in a let" : "in a body", true);
            kinds.add("undefined", (body.children[0] as Node).children[0] instanceof Leaf);
            kinds.add(
              "an argument assigns it",
              made.children.slice(1).some((a) => a instanceof Node && a.head === "block-p" && text((a.children[0] as Node).children[0]) === "t"),
            );
          }
        }
        if (n.head === "function" || n.head === "function-=") {
          const [f, ...params] = callOf(n).children;
          kinds.add("own name", params.map(parameter).includes(text(f) as string));
        }
      }
    }
    for (const [kind, count] of kinds.counts) expect(count, kind).toBeGreaterThan(20);
  });

  test("declared return types are made (#2085), each of DEF_RETURN_TYPES", () => {
    const made = new Map<string, number>();
    for (const tree of trees("defrun")) {
      for (const d of nodes(tree)) {
        if ((d.head === "function" || d.head === "function-=") && (d.children[0] as Node).head === "::-i") {
          const t = text((d.children[0] as Node).children[1]) as string;
          made.set(t, (made.get(t) ?? 0) + 1);
        }
      }
    }
    for (const t of new Set(Object.values(DEF_RETURN_TYPES).flatMap((kinds) => kinds.map(([rt]) => rt)))) expect(made.get(t) ?? 0, t).toBeGreaterThan(5);
  });

  test("every form and annotation names sorts that have values", () => {
    const sorts = new Set(Object.keys(DEF_VALUES));
    for (const [sort, forms] of Object.entries(DEF_FORMS)) {
      expect(sorts.has(sort)).toBe(true);
      for (const f of forms) for (const h of template(f).holes) expect(sorts.has(h.sort ?? ""), f).toBe(true);
    }
    for (const [t, takes] of DEF_ANNOTATIONS) {
      expect(template(t).holes.map((h) => h.name)).toEqual(["p"]);
      for (const s of takes) expect(sorts.has(s)).toBe(true);
    }
    for (const [, takes, gives] of DEF_HELD) for (const s of [...takes, gives]) expect(sorts.has(s)).toBe(true);
  });
});

describe("M5's run programs (m5run) and M4's (m4prog)", () => {
  test("every while is bounded", () => {
    // A loop's counter is the root of its condition, or under its `&&`, and is reset just before.
    let loops = 0;
    for (const tree of trees("m5run")) {
      const above = new Map<Tree, Node>();
      for (const t of nodes(tree)) for (const c of t.children) above.set(c, t);
      const flat = (tree as Node).children.flatMap((line) => (line instanceof Node && line.head === "toplevel-;" ? [...line.children] : [line]));
      for (const loop of nodes(tree)) {
        if (loop.head !== "while") continue;
        loops++;
        const cond = loop.children[0] as Node;
        const bound = (cond.head === "&&" ? cond.children[0] : cond) as Node;
        const k = text(((bound.children[0] as Node).children[0] as Tree)) as string;
        expect(k).toMatch(/^k[1-3]$/);
        expect(bound as Tree).toEqual(template(`(call-i (= ${k} (call-i ${k} + 1)) <= 3)`).fill());
        const parent = above.get(loop) as Node;
        const row = parent.head.startsWith("toplevel") ? flat : [...parent.children];
        const i = row.indexOf(loop);
        expect(row[i - 1]).toEqual(template(`(= ${k} 0)`).fill());
        // Nothing in the body sets the counter.
        const set = [...nodes(loop.children[1] as Tree)].filter((n) => (n.head === "=" || n.head === "op=") && n.children[0] instanceof Leaf).map((n) => text(n.children[0]));
        expect(set).not.toContain(k);
      }
    }
    expect(loops).toBeGreaterThan(300);
  });

  test("comparisons chain", () => {
    // Chains grow past three operands, every comparison a generator has is found inside one, and no
    // tuple is in one: M5 compares tuples only for equality.
    for (const name of ["m4prog", "m5run"]) {
      const chains = trees(name).flatMap((tree) => [...nodes(tree)].filter((n) => n.head === "comparison"));
      const lengths = chains.map((n) => Math.floor(n.children.length / 2) + 1);
      expect(lengths.filter((k) => k >= 4).length, name).toBeGreaterThan(100);
      expect(Math.max(...lengths), name).toBeGreaterThan(5);
      const inside = new Set(chains.flatMap((n) => n.children.filter((_, i) => i % 2 === 1).map((op) => text(op) as string)));
      expect([...inside].sort(), name).toEqual((OPERATORS[name] as string[]).filter((op) => COMPARISON.has(op)).filter((op, i, all) => all.indexOf(op) === i).sort());
      for (const n of chains) expect(n.children.some((x) => x instanceof Node && x.head.startsWith("tuple")), oneLine(n)).toBe(false);
    }
  });

  test("powers", () => {
    // `^` and `^=` are made, by no negative literal, which Verne refuses (#940); and the least `Int64` is
    // bracketed under one, since `^` binds tighter than its sign.
    let least = 0;
    for (const name of ["m4prog", "m5run"]) {
      let powers = 0;
      for (const tree of trees(name)) {
        for (const n of nodes(tree)) {
          if ((n.head !== "call-i" && n.head !== "op=") || text(n.children[1]) !== "^") continue;
          powers++;
          const right = n.children[2];
          expect(right instanceof Leaf && right.text.startsWith("-"), oneLine(n)).toBe(false);
          expect(right instanceof Node && (right.head === "call-pre" || right.head === "block-p"), oneLine(n)).toBe(false);
          if (text(n.children[0]) === "-9223372036854775808") {
            least++;
            expect(source(n).startsWith("(-9223372036854775808) ^ ")).toBe(true);
          }
        }
      }
      expect(powers, name).toBeGreaterThan(100);
    }
    expect(least).toBeGreaterThan(0);
  });

  test("a call's keyword names are distinct", () => {
    // M4's calls name each keyword once: a repeated one is an error in Julia's lowering.
    for (const tree of trees("m4prog")) {
      for (const n of nodes(tree)) {
        if (n.head !== "call" && n.head !== "call-pre") continue;
        const kws = n.children.slice(1).filter(assigns).map((a) => text(a.children[0]));
        expect(new Set(kws).size, oneLine(n)).toBe(kws.length);
      }
    }
  });
});

test("the empty stream is a program", () => {
  // Shrinking ends at zeros, so every generator must take them.
  for (const name of ["m4prog", "m5run", "defrun"]) {
    const c = new Choices([]);
    expect((GENERATORS[name] as (c: Choices) => bigint)(c), name).toBeGreaterThan(0n);
    // 41: `defrun`'s declared return type (#2085) takes one draw more.
    expect(c.made.length, name).toBeLessThan(41);
  }
});
