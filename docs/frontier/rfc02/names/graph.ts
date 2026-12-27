// Each operation has two spellings. The generator never resolves a name.
export type Key = [number, number];
export type Event = {m: number; expr: string; term: string};
export type Query = [number, number, number];
export type Graph = {edition?: string; size: number; bare: number[]; events: Event[]; queries: Query[]};
export const symbols = ["", "Base", "Core", "Main", "M4", "M5", "M6", "M7", "M8", "M9",
  "vx", "vy", "@vm", "@vn", "Int", "println", "@isdefined", "eval", "include", "w1", "w2", "w3", "w4", "w5", "w6", "w7", "w8"];
const key = (m: number, x: number) => `(${m}, ${x})`;
const list = (xs: (number | string)[]) => xs.length ? "[ " + xs.join(", ") + " ]" : "[]";
const label = (m: number) => symbols[m];
const edit = (m: number, expr: string, term: string): Event => ({m, expr, term});
export const mark = (m: number, x: number, ex = true) =>
  edit(m, `Expr(:${ex ? "export" : "public"}, Symbol("${symbols[x]}"))`, `flag ${key(m,x)} ${ex}`);
export const use = (m: number, j: number) =>
  edit(m, `:(using ..${label(j)})`, `useAll ${m} ${j}`);
export const take = (m: number, x: number, j: number, y: number, imp: boolean) =>
  edit(m, `:(${imp ? "import" : "using"} ..${label(j)}: ${symbols[y]}${x === y ? "" : " as " + symbols[x]})`,
    `take ${key(m,x)} ${key(j,y)} ${imp} true`);
export const set = (m: number, x: number, v: number, local = true) =>
  edit(m, local ? `:(${symbols[x]} = ${v})` : `:(${label(m)}.${symbols[x]} = ${v})`,
    `write ${key(m,x)} ${local} ${v}`);
export const weak = (m: number, x: number) =>
  edit(m, `:(global ${symbols[x]})`, `letGlobal ${key(m,x)}`);
export const constant = (m: number, x: number, v: number) =>
  edit(m, `:(const ${symbols[x]} = ${v})`, `letConst ${key(m,x)} ${v}`);
export const macro = (m: number) =>
  edit(m, `:(macro vm(); ${20 + m}; end)`, `letConst ${key(m,12)} ${20 + m}`);

// Deterministic draws, one stream per graph. The first cases in each group
// force a particular topology, while all groups receive independent edits.
export function graph(index: number): Graph {
  let seed = Math.imul(index + 137, 0x9e3779b1) >>> 0;
  function draw(n: number) {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) % n;
  }
  function shuffle<T>(xs: T[]) {
    for (let i = xs.length - 1; i > 0; --i) {
      const j = draw(i + 1);
      [xs[i],xs[j]] = [xs[j],xs[i]];
    }
    return xs;
  }
  const size = 2 + index % 5;
  const mods = Array.from({length:size}, (_, i) => i + 4);
  const bare = mods.filter(() => draw(4) === 0);
  const [a,b,c,d] = shuffle([...mods]);
  const operations: Event[] = [];
  const focus: Key[] = [[a,10], [b,10]];
  const values = () => 11 + draw(3);
  const other = (m: number) => mods.filter(x => x !== m)[draw(size - 1)];
  const mode = Math.floor(index / 5) % 10;
  switch (mode) {
    case 0: // An implicit cycle, with or without an exit.
      operations.push(mark(a,10), mark(b,10), use(a,b), use(b,a));
      if (c) operations.push(mark(c,10), use(b,c), constant(c,10,values()));
      break;
    case 1: // A shared cell through two paths, sometimes via an explicit link.
      operations.push(set(a,10,11), mark(a,10), use(b,a), mark(b,10));
      if (c) operations.push(use(c,a), use(c,b)), focus.push([c,10]);
      break;
    case 2: // Equal constants need not have the same binding.
    case 3:
      operations.push(mark(a,10), mark(b,10), constant(a,10,11), constant(b,10,mode === 2 ? 11 : 12));
      if (c) operations.push(use(c,a), use(c,b)), focus.push([c,10]);
      else operations.push(use(a,b));
      break;
    case 4: // An alias chain, with some imports preceding their target.
      operations.push(constant(4,10,values()));
      for (let i=5; i<size+4; ++i) operations.push(take(i,10,i-1,10,!!draw(2)));
      focus.push([size+3,10]);
      break;
    case 5: // An exported macro and a renamed macro.
      operations.push(macro(a), mark(a,12), use(b,a), take(b,13,a,12,!!draw(2)));
      focus.push([b,12],[b,13]);
      break;
    case 6: // Mutual explicit imports in distinct names.
      operations.push(take(a,11,b,10,true), take(b,11,a,10,false), set(b,10,11), constant(a,10,12));
      focus.push([a,11],[b,11]);
      break;
    case 7: // A declaration, a later fill, and a possible local shadow.
      operations.push(weak(a,10), set(a,10,13), mark(a,10), use(b,a));
      break;
    case 8:
      operations.push(mark(a,10,false), constant(a,10,11), use(b,a), take(b,11,a,10,!!draw(2)));
      focus.push([b,11]);
      break;
    case 9:
      operations.push(mark(a,10), use(b,a), constant(a,10,values()), constant(a,10,14));
      if (d) operations.push(use(d,a), mark(d,10), use(b,d));
      break;
  }
  // Explicit same-name links always decrease the module number. A vy may
  // point to vx in either direction. This avoids rc1's unbounded link loop.
  for (const m of shuffle([...mods])) {
    const x = 10 + draw(2), j = other(m);
    operations.push(use(m,j));
    if (draw(3)) operations.push(mark(m,x,draw(5) !== 0));
    switch (draw(7)) {
      case 0: operations.push(weak(m,x)); break;
      case 1: operations.push(set(m,x,values())); break;
      case 2: operations.push(take(m,11,j,10,!!draw(2))); break;
      case 3: operations.push(take(Math.max(m,j),x,Math.min(m,j),x,!!draw(2))); break;
      case 4: operations.push(mark(j,x,false)); break;
      default: operations.push(constant(m,x,values()));
    }
  }
  const events = shuffle(operations);
  if (draw(2)) events.push(set(b,10,15,!!draw(2)));
  // Extra seeds force lookups between edits. Half of the ordinary binding
  // probes use the module-level spelling of @isdefined.
  if (index >= 5000) {
    for (const [m,x] of focus) {
      const macro = x === 10 && !bare.includes(m) && !!draw(2);
      events.splice(draw(events.length),0,edit(m,
        macro ? ":(@isdefined vx)" : `:(isdefined(${label(m)}, Symbol("${symbols[x]}")))`,
        `probe ${key(m,x)}`));
    }
  }
  const end = events.length;
  const queries: Query[] = [];
  function ask(t: number, m: number, x: number) {
    if (!queries.some(([u,j,y]) => u === t && j === m && y === x)) queries.push([t,m,x]);
  }
  for (const [m,x] of focus) {
    ask(end,m,x);
    ask(draw(end),m,x);
  }
  for (const m of mods) ask(end,m,10+draw(2));
  ask(draw(end),b,10+draw(2));
  ask(draw(end+1),a,[1,2,3,14,15,16,17,18,b,a][draw(10)]);
  return {size,bare,events,queries};
}

export function render(g: Graph) {
  const {size,bare,events,queries} = g;
  const body = Array.from({length:size}, (_,i) => (bare.includes(i+4) ? "baremodule " : "module ") + label(i+4) + " end");
  const save = (i: number) => {
    if (queries.some(q => q[0] === i)) body.push(`w${i} = Base.get_world_counter()`);
  };
  save(0);
  events.forEach(({m,expr,term}, i) => {
    body.push(`Main.GraphProbe.action(${label(m)}, ${expr}${term.startsWith("probe ") ? ", true" : ""})`);
    save(i+1);
  });
  for (const [t,m,x] of queries) body.push(`Main.GraphProbe.report(w${t}, ${label(m)}, Symbol("${symbols[x]}"))`);
  // An alias redirects to a second symbol at most once. There are also
  // the two library modules. The extra margin covers the enclosing module.
  const term = `batch ${2*(size+3)} (initial ${list(bare)}) ${list(events.map(e => e.term))} ${list(queries.map(([w,m,x]) => `(${w}, ${key(m,x)})`))}`;
  return {source:body.join("\n")+"\n", term, width:events.length + queries.length * 10};
}
