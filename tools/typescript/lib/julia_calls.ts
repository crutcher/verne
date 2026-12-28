/**
 * The call graph of Julia's own tests as programs (#2551, layer 4), and what it orders and counts.
 *
 * `tools/julia/julia_tests_calls.jl` reads each program in the reference Julia and writes the Base, Core
 * and stdlib methods it calls, and the methods those call, from Julia's inference (its header says how,
 * and how precise that is). The graph's nodes are the methods' specialisations (here "methods"); each
 * belongs to a **function**, named as a program would write it (`gcd`, `Base.divgcd`,
 * `Base.Math.sin_kernel`). Specialisations, not functions or methods, because joined they reach nearly
 * everything: `+(::Number, ::Number)` promotes, so its specialisations together reach every type's `+`,
 * and nodes joined so make one cycle of most of Base (3,065 of 7,191 methods, in the first graph). From
 * the graph:
 *
 * - **the dependency order** of the programs (`order`): a program comes before every program whose
 *   reach (the methods it calls, and all they call in turn) strictly holds its own. It is the order in
 *   which the expected-pass set grows, and in which `check` reports failures: a failure's cause comes
 *   first;
 * - **closures over the graph** (`closures`): each node's set, its own items with every set it reaches,
 *   one pass over the strongly connected components, so a cycle (`show` calls `print` calls `show`)
 *   shares one set;
 * - **the blockers downstream of each function** (`downstream`): a function Verne lacks can run only by
 *   Base's own code, so each of its methods needs everything it calls that Verne also lacks; a function
 *   Verne has is a leaf, as its own implementation needs none of Base's. A blocker is downstream of a
 *   program, or of a function Verne lacks, when that one reaches it through methods of functions Verne
 *   lacks.
 */

/** A program's line from `julia_tests_calls.jl`: its direct callees, numbered in the batch, and why it stopped early. */
interface ProgramLine {
  id: string;
  direct: number[];
  error?: string;
}

/** A method's line: the batch's number for it, the function it belongs to (`probe`), where it is, what it calls. */
interface NodeLine {
  node: number;
  module: string;
  name: string;
  probe: string;
  file: string;
  line: number;
  /** The specialisation's types, hashed; `*` for a dynamic site's method. */
  spec: string;
  calls: number[];
}

/** The programs' call graph, by specialisation: `PROBE @ MODULE FILE:LINE SPEC`. */
export interface Graph {
  /** Each program's direct callees. */
  direct: Map<string, Set<string>>;
  /** Each method's callees, itself left out. */
  calls: Map<string, Set<string>>;
  /** Each method's function, as a program writes it. */
  fn: Map<string, string>;
  /** The programs the walker stopped in early, with why: what it read up to there still counts. */
  errors: Map<string, string>;
}

export const emptyGraph = (): Graph => ({ direct: new Map(), calls: new Map(), fn: new Map(), errors: new Map() });

/** A method's function (a method the graph doesn't name is its own function: tests build graphs so). */
export const fnOf = (g: Graph, m: string) => g.fn.get(m) ?? m;

/** Each function's methods. */
export function methodsOf(g: Graph): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const m of g.calls.keys()) add(out, fnOf(g, m)).add(m);
  return out;
}

const add = <K, V>(m: Map<K, Set<V>>, k: K): Set<V> => {
  let s = m.get(k);
  if (s === undefined) {
    s = new Set();
    m.set(k, s);
  }
  return s;
};

/**
 * Joins one run of `julia_tests_calls.jl` into `g`. A run numbers its methods itself, and writes a
 * method again when it finds more calls; its lines are joined. A run cut short may name a method it
 * never wrote a line for: that call is left out.
 */
export function joinBatch(g: Graph, text: string): void {
  const key = new Map<number, string>();
  const nodes: NodeLine[] = [];
  const programs: ProgramLine[] = [];
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue;
    const o = JSON.parse(line) as NodeLine | ProgramLine;
    if ("node" in o) {
      const m = `${o.probe} @ ${o.module} ${o.file}:${o.line} ${o.spec}`;
      key.set(o.node, m);
      g.fn.set(m, o.probe);
      nodes.push(o);
    } else programs.push(o);
  }
  for (const n of nodes) {
    const m = key.get(n.node) as string;
    const out = add(g.calls, m);
    for (const c of n.calls) {
      const h = key.get(c);
      if (h !== undefined && h !== m) out.add(h);
    }
  }
  for (const p of programs) {
    const d = add(g.direct, p.id);
    for (const n of p.direct) {
      const h = key.get(n);
      if (h !== undefined) d.add(h);
    }
    if (p.error !== undefined) g.errors.set(p.id, p.error);
  }
  for (const s of [...g.calls.values(), ...g.direct.values()]) for (const m of s) add(g.calls, m);
}

// ---- Bit sets, a word per 32 items.

export type Bits = Uint32Array;
export const bits = (n: number): Bits => new Uint32Array((n + 31) >>> 5);
export const setBit = (b: Bits, i: number) => {
  b[i >>> 5] = (b[i >>> 5] ?? 0) | (1 << (i & 31));
};
export const hasBit = (b: Bits, i: number) => ((b[i >>> 5] ?? 0) & (1 << (i & 31))) !== 0;
export const orInto = (a: Bits, b: Bits) => {
  for (let i = 0; i < a.length; i++) a[i] = (a[i] ?? 0) | (b[i] ?? 0);
};
export function countBits(b: Bits): number {
  let n = 0;
  for (let w of b) {
    w = w - ((w >>> 1) & 0x55555555);
    w = (w & 0x33333333) + ((w >>> 2) & 0x33333333);
    n += (((w + (w >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }
  return n;
}
export function* eachBit(b: Bits): Generator<number> {
  for (let i = 0; i < b.length; i++) {
    let w = b[i] ?? 0;
    while (w !== 0) {
      const low = w & -w;
      yield i * 32 + (31 - Math.clz32(low));
      w ^= low;
    }
  }
}

/**
 * The strongly connected components of a graph on `0..n-1` (Tarjan's, with a stack of its own: the
 * graph is deep). Returns each node's component, the components numbered as found, so that a component
 * comes after every component it reaches.
 */
export function components(n: number, succ: (i: number) => readonly number[]): { comp: Int32Array; count: number } {
  const index = new Int32Array(n).fill(-1);
  const low = new Int32Array(n);
  const comp = new Int32Array(n).fill(-1);
  const onStack = new Uint8Array(n);
  const stack: number[] = [];
  let next = 0;
  let count = 0;
  for (let root = 0; root < n; root++) {
    if (index[root] !== -1) continue;
    // Each frame: a node and how many of its successors are done.
    const frames: [number, number][] = [[root, 0]];
    index[root] = low[root] = next++;
    stack.push(root);
    onStack[root] = 1;
    while (frames.length > 0) {
      const top = frames[frames.length - 1] as [number, number];
      const [v, k] = top;
      const ss = succ(v);
      if (k < ss.length) {
        top[1] = k + 1;
        const w = ss[k] as number;
        if (index[w] === -1) {
          index[w] = low[w] = next++;
          stack.push(w);
          onStack[w] = 1;
          frames.push([w, 0]);
        } else if (onStack[w]) low[v] = Math.min(low[v] as number, index[w] as number);
        continue;
      }
      frames.pop();
      const parent = frames[frames.length - 1];
      if (parent !== undefined) low[parent[0]] = Math.min(low[parent[0]] as number, low[v] as number);
      if (low[v] === index[v]) {
        for (;;) {
          const w = stack.pop() as number;
          onStack[w] = 0;
          comp[w] = count;
          if (w === v) break;
        }
        count++;
      }
    }
  }
  return { comp, count };
}

/**
 * Each node's closure: its own items (`own(i)`, indices below `width`) and those of every node it
 * reaches. The nodes of a cycle share one set (the same object).
 */
export function closures(n: number, succ: (i: number) => readonly number[], own: (i: number) => readonly number[], width: number): Bits[] {
  const { comp, count } = components(n, succ);
  const members: number[][] = Array.from({ length: count }, () => []);
  for (let i = 0; i < n; i++) members[comp[i] as number]?.push(i);
  const sets: Bits[] = new Array(count);
  // Components are numbered so that one comes after every component it reaches.
  for (let c = 0; c < count; c++) {
    const set = bits(width);
    for (const i of members[c] ?? []) {
      for (const x of own(i)) setBit(set, x);
      for (const j of succ(i)) if (comp[j] !== c) orInto(set, sets[comp[j] as number] as Bits);
    }
    sets[c] = set;
  }
  return Array.from({ length: n }, (_, i) => sets[comp[i] as number] as Bits);
}

/** The graph's methods, indexed. */
export function indexed(g: Graph): { names: string[]; at: Map<string, number>; succ: number[][] } {
  const names = [...g.calls.keys()].sort();
  const at = new Map(names.map((m, i) => [m, i]));
  const succ = names.map((f) => [...(g.calls.get(f) ?? [])].map((c) => at.get(c) as number).sort((a, b) => a - b));
  return { names, at, succ };
}

/** A program's place in the dependency order: how many methods it reaches, and calls directly. */
export interface Placed {
  id: string;
  reach: number;
  direct: number;
}

/**
 * The programs in dependency order: by how many methods each reaches, then how many it calls directly,
 * then by id. A program whose reach strictly holds another's reaches more, so it comes later: this is
 * a topological order of the reach sets' inclusion.
 */
export function order(g: Graph): Placed[] {
  const { names, at, succ } = indexed(g);
  const reach = closures(names.length, (i) => succ[i] ?? [], (i) => [i], names.length);
  const placed = [...g.direct].map(([id, d]) => {
    const set = bits(names.length);
    for (const f of d) orInto(set, reach[at.get(f) as number] as Bits);
    return { id, reach: countBits(set), direct: d.size };
  });
  return placed.sort((a, b) => a.reach - b.reach || a.direct - b.direct || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** A blocker's counts over the graph: what has it downstream, and what has it alone. */
export interface Downstream {
  programs: number;
  functions: number;
  /** Programs and functions it is the only blocker downstream of. */
  alone: number;
}

/**
 * Each blocker's downstream counts. `lacks` says which functions Verne lacks, a method of one standing
 * behind the blocker `name:F`; a method of a function Verne has is a leaf. `gaps` gives each program's
 * own blockers (its refusal code, the names it reads that Verne lacks). A program's blockers downstream
 * are its own and those of every method it reaches through methods of lacking functions; a lacking
 * function's are those its methods reach so, less itself: what must be lifted before Base's own code
 * for it can run. Counts are over the programs of `gaps` and the lacking functions; `alone` counts those
 * whose only blocker it is. With `key`, blockers are counted by their key (an issue that lifts several):
 * a node counts once for a key, and `alone` when it has one key.
 */
export function downstream(
  g: Graph,
  lacks: (f: string) => boolean,
  gaps: Map<string, Set<string>>,
  key: (blocker: string) => string = (b) => b,
): Map<string, Downstream> {
  const { names, at, succ } = indexed(g);
  const blockers: string[] = [];
  const bat = new Map<string, number>();
  const blocker = (b: string) => {
    let i = bat.get(b);
    if (i === undefined) {
      i = blockers.length;
      blockers.push(b);
      bat.set(b, i);
    }
    return i;
  };
  const fns = names.map((m) => fnOf(g, m));
  const lacking = fns.map((f) => lacks(f));
  const own = fns.map((f, i) => (lacking[i] ? [blocker(`name:${f}`)] : []));
  for (const bs of gaps.values()) for (const b of bs) blocker(b);
  const width = blockers.length;
  const sets = closures(names.length, (i) => (lacking[i] ? (succ[i] ?? []) : []), (i) => own[i] ?? [], width);
  const out = new Map<string, Downstream>();
  const tally = (keys: Set<string>, program: boolean) => {
    for (const k of keys) {
      const d = out.get(k) ?? { programs: 0, functions: 0, alone: 0 };
      if (program) d.programs++;
      else d.functions++;
      if (keys.size === 1) d.alone++;
      out.set(k, d);
    }
  };
  const keysOf = (set: Bits, self: number, into: Set<string> = new Set()) => {
    for (const b of eachBit(set)) if (b !== self) into.add(key(blockers[b] as string));
    return into;
  };
  // A lacking function's keys: its methods', joined.
  const byFn = new Map<string, Set<string>>();
  names.forEach((_, i) => {
    if (!lacking[i]) return;
    const f = fns[i] as string;
    byFn.set(f, keysOf(sets[i] as Bits, (own[i] as number[])[0] as number, byFn.get(f)));
  });
  for (const keys of byFn.values()) tally(keys, false);
  for (const [id, bs] of gaps) {
    const set = bits(width);
    for (const b of bs) setBit(set, bat.get(b) as number);
    for (const m of g.direct.get(id) ?? []) {
      const i = at.get(m);
      if (i !== undefined) orInto(set, sets[i] as Bits);
    }
    tally(keysOf(set, -1), true);
  }
  return out;
}

/** A function's counts: the programs that call it themselves, and those that reach it. */
export interface Use {
  direct: number;
  reach: number;
}

/** Each function's use by the programs that `among` keeps: which Base functions most programs need. */
export function uses(g: Graph, among: (id: string) => boolean = () => true): Map<string, Use> {
  const { names, at, succ } = indexed(g);
  const reach = closures(names.length, (i) => succ[i] ?? [], (i) => [i], names.length);
  const fns = names.map((m) => fnOf(g, m));
  const out = new Map<string, Use>(fns.map((f) => [f, { direct: 0, reach: 0 }]));
  for (const [id, d] of g.direct) {
    if (!among(id)) continue;
    const set = bits(names.length);
    for (const m of d) orInto(set, reach[at.get(m) as number] as Bits);
    for (const f of new Set([...d].map((m) => fnOf(g, m)))) (out.get(f) as Use).direct++;
    for (const f of new Set([...eachBit(set)].map((i) => fns[i] as string))) (out.get(f) as Use).reach++;
  }
  return out;
}

/** What retiring a stand-in needs (#3001): its methods in the graph, and the blockers its full call chain meets. */
export interface Retirement {
  methods: number;
  /** The functions Verne lacks that the chain reaches, nearest first (a breadth-first walk's order). */
  blockers: string[];
}

/**
 * What retiring each of `targets` needs, functions Verne now has as builtins (eval's stand-ins, #2725):
 * once retired, each of its methods runs from Base's source, so it needs everything that source calls.
 * The walk starts at the target's methods and follows the callees of every method whose function would
 * run from Base's source then, one Verne lacks or another target (retired with it), and stops at a
 * method of a function Verne has, a leaf as in `downstream`. Each function it meets that Verne lacks and
 * isn't a target is a blocker: Base's code for it must load first. A target ready for retirement has
 * none. Unlike `builtins_rank.ts`'s own count, one level of lowered code, this follows the whole chain.
 */
export function retirements(g: Graph, lacks: (f: string) => boolean, targets: Set<string>): Map<string, Retirement> {
  const { names, succ } = indexed(g);
  const fns = names.map((m) => fnOf(g, m));
  const runsFromSource = fns.map((f) => targets.has(f) || lacks(f));
  const out = new Map<string, Retirement>();
  for (const t of targets) {
    const starts = names.flatMap((_, i) => (fns[i] === t ? [i] : []));
    const seen = new Set<number>(starts);
    const queue = [...starts];
    const blockers: string[] = [];
    const found = new Set<string>();
    for (let k = 0; k < queue.length; k++) {
      const i = queue[k] as number;
      for (const j of succ[i] ?? []) {
        if (j === undefined || seen.has(j)) continue;
        seen.add(j);
        const f = fns[j] as string;
        if (!runsFromSource[j]) continue;
        if (!targets.has(f) && !found.has(f)) {
          found.add(f);
          blockers.push(f);
        }
        queue.push(j);
      }
    }
    out.set(t, { methods: starts.length, blockers });
  }
  return out;
}
