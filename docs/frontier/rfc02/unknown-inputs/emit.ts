// bun flatten.ts FUNCTION Module [--image ImageModule] [--source FILE.jl] [--loop FUNCTION:LINE]
// Explore with abstract words and addresses. At every cut, emit an equation
// for the actual state. Only the checker can decide whether those cuts suffice.
import { args, batchTests, dispatch, floatTerms, entryLayout, event as selectedEvent, fun, helpers,
  id, image, job, loopNumber, loopOnly, methodEvent, number, splitScan, windowed } from "./input";
import { fail, items, lit, nice, shape, show, type T } from "./terms";
import { ask, generate, query, questions, ScanLimit } from "./checker";
import { prefixes } from "./prefix";
import { allocate, lookup, store, type History } from "./history";

const began = performance.now();
let { heads, keep, label, method, specialized } = entryLayout;
let N = entryLayout.code.length;
const list = (xs: (number | string)[]) => xs.length ? `[ ${xs.join(", ")} ]` : "[]";
const terms = (...parts: string[]) => parts.filter(Boolean).join(" ");
const group = (names: string[], type: string) => names.length ? `(${names.join(" ")} : ${type})` : "";
const indent = (s: string) => s.replace(/^(?=.)/gm, "  ");
const block = (parts: string[], open = false) => parts.length > 1
  ? `${open ? "abbrev " : ""}mutual\n${indent(parts.join("\n"))}` : parts.join("");
const apply = (op: string, ...args: string[]) => `(${terms(op, ...args)})`;
const word = (v: T) => {
  if (v.op !== "bits" || shape(v.args[0]!) !== "named(16,empty)") fail("expected an Int64: " + shape(v).slice(0, 140));
  return show(nice(v.args[1]!), true);
};
// A literal reference identifies an object, but does not say what its
// cells contain. Never turn a probe's arbitrary address into a constant.
function portable(v: T): boolean {
  if (v.op === "ptr" || v.op === "placed") return false;
  if (v.op === "ref" || v.op === "item") {
    const ref = v.args[1]!;
    if (ref.op !== "start" || lit(ref.args[0]!) === undefined) return false;
  }
  return v.args.every(portable);
}
const vectors = args.filter(a => a.kind === "vec");
const boxes = args.filter(a => a.kind === "box");
const vec = vectors.length > 0, two = vectors.length === 2;
const candidates = batchTests && dispatch && vec && !heads.length ? helpers() : undefined;
if (vectors.length > 2 || boxes.length > 1 || (vec && boxes.length))
  fail("object arguments must be one single-field box or at most two vectors");
const refNames = vec ? (two ? ["dest", "src"] : ["dest"]) : ["addr"];
// Type reflection can itself run a loop. Only use the vector wrapper
// rule when a callee actually receives a caller vector.
const carriesVector = (v: T): boolean =>
  (v.op === "ref" && refNames.includes(v.args[1]!.op)) || v.args.some(carriesVector);
const names = ["a", "b"];
const scalars = args.filter(a => a.kind === "word" || a.kind === "uint" || a.kind === "bool" || a.kind === "char");
const words = scalars.map(a => a.name);
const paramsOf = scalars.some(a => a.kind === "bool")
  ? scalars.map(a => group([a.name], a.kind === "bool" ? "Bool" : "ℕ")).join(" ")
  : group(words, "ℕ");
type Choices = Record<string, string>;
const argList = (probe: boolean, choices: Choices = {}) => list(args.map(a => {
  if (a.kind === "word") return `i ${a.name}`;
  if (a.kind === "uint") return `bits UInt64 ${a.name}`;
  if (a.kind === "char") return `bits Char ${a.name}`;
  if (a.kind === "bool") return `bool ${choices[a.name] ?? a.name}`;
  if (a.kind === "box") return `ref ${a.ty} ${probe ? "addr" : "loc.p"}`;
  const n = vectors.indexOf(a);
  return "vector_at " + (probe ? refNames[n] : names[n] + ".front.p");
}));
const call = (probe: boolean, choices?: Choices) => `calls ${probe ? "(record w { below = [] })" : "w"} g (fn ${number}) ${argList(probe, choices)}`;
type Box = { ty: string; size?: string };
let box: Box | undefined = boxes[0] && { ty: boxes[0].ty };
const local = () => box?.size !== undefined;
const loc = () => local() ? `(fresh w ${box!.size})` : "loc";
const refs = () => vec ? names.slice(0, vectors.length).map(a => a + ".front.p") : box ? [loc() + ".p"] : [];
const locations = () => vec ? group(names.slice(0, vectors.length), "Vec") : boxes.length ? "(loc : Loc)" : "";
const initial = () => vec ? ["xs0", ...(two ? ["ys", "same"] : [])] : boxes.length ? ["r0"] : [];
const dataParams = () => vec ? group(two ? ["xs0", "ys"] : ["xs0"], "List ℕ") + (two ? " (same : Bool)" : "") : boxes.length ? "(r0 : ℕ)" : "";
const pre = () => dual ? "(initial_a : Both a b same xs0 (cond same xs0 ys) w.heap w.heap)"
  : vec ? "(initial_a : Has a xs0 w.heap)" + (two ? " (link : Link a b same ys w.heap)" : "")
  : boxes.length ? `(initial_a : get loc.p w.heap ≡ some (object ${box!.ty} loc r0))` : "";
const env = () => terms("(w : Rest) (g : Frame)", locations(), paramsOf, dataParams());
const evars = () => terms("w g", (vec ? names.slice(0, vectors.length) : boxes.length ? ["loc"] : []).join(" "), ...words, ...initial());
const installed = new Set<string>();
const proofEnv = () => terms(env(), pre(), ...[...installed].map(r => `(obj${r} : InstalledAt image ${r} w.heap)`));
const proofArgs = () => terms(evars(), pre() ? "initial_a" : "", two && !dual ? "link" : "",
  ...[...installed].map(r => "obj" + r));
const inside = () => apply("inside", evars());
const caller = () => local() ? apply("grown", "w") : "w";

// Replace just the numeric payloads of slots and live SSA cells by variables.
// A tuple (including the iterator's state) may contain several such payloads.
type Head = { pc: number; key: string; slots: T[]; live: T[]; nums: string[]; loose: string[]; def: string; tree?: Tree };
const found = new Map<string, Head>();
const firstVisit = Symbol();
function fields(t: T, stem: string, nums: string[], actual?: T): string {
  if (t.op === "bits") {
    const v = actual ? show(nice(actual.args[1]!), true) : stem;
    nums.push(v);
    return shape(t.args[0]!) === "named(16,empty)" ? `i ${v}` : `bits ${show(t.args[0]!, true)} ${v}`;
  }
  if (t.op === "struct" || t.op === "more" || t.op === "some") {
    return t.op + " " + t.args.map((part, n) => {
      if (t.op === "struct" && n === 0) return show(part, true);
      return part.args.length ? `(${fields(part, stem + (t.op === "more" ? n : ""), nums, actual?.args[n])})` : show(part);
    }).join(" ");
  }
  return show(t);
}
const addresses = () => box || vec ? refNames : [];
const atParams = (h: Head) => terms(group(h.nums, "ℕ"), group(h.loose, "Cell"), `(c : Cells ${N})`);
const atVars = (h: Head) => terms(...h.nums, ...h.loose, "c");
function register(pc: number, slots: T[], live: T[]) {
  // The iterator slot at a loop head can hold either a pair or nothing.
  // Compare the same fields that the frame abstraction keeps fixed. A
  // loose slot in an existing head already accepts any cell.
  const same = (t: T, u: T) => fields(t, "_", []) === fields(u, "_", []);
  const variants = [...found.values()].filter(h => h.pc === pc);
  for (const h of variants) {
    if (h.slots.length === slots.length && h.live.length === live.length &&
        h.slots.every((t, j) => t.op === "none" || same(t, slots[j]!)) &&
        h.live.every((t, j) => same(t, live[j]!))) return h;
  }
  const key = variants.length ? pc + "_" + (variants.length + 1) : String(pc);
  const h: Head = { pc, key, slots, live, nums: [], loose: [], def: "" };
  const vals = slots.map((slot, n) => {
    const key = label(n) + (n + 1);
    if (slot.op === "none") { h.loose.push(key); return key; }
    return fields(slot, key, h.nums);
  });
  const keepers = live.map((cell, j) => fields(cell, "ssa" + keep[j], h.nums));
  const last = Math.max(0, ...keep);
  let cs = "c" + ".1".repeat(last);
  for (let k = last; k >= 1; k--)
    cs = `(${keepers[keep.indexOf(k)] ?? "c" + ".1".repeat(k - 1) + ".0"}, ${cs})`;
  const refs = addresses();
  h.def = `abbrev pub at${key} : ${terms("(w : Rest)", group(refs, "Ref"), atParams(h))} → State
at${key} ${terms("w", ...refs, atVars(h))} = state_at ${specialized ? "(specialized w)" : "w"} (${method}) ${pc} ${list(vals)} (cells ${N} ${cs})\n`;
  found.set(key, h);
  return h;
}

type Memory = History & { heap: string; has: string; right?: string };
// Start with the stronger frame condition that only a can change.
// If b is written, replay the same questions with two mutable lists.
const needBoth = Symbol();
let dual = false;
let history = false;
// Probe names stand for arbitrary numbers. The emitted equation substitutes
// the real list lengths, lookup results and names, which may be large terms.
type Context = {
  depth: number; root?: Head; state: string; mem: Memory; bind: Map<string, string>;
  facts: Map<string, { truth: boolean; proof: string }>;
  ahead?: T; remaining?: number;
};
type Tree = { moves: number; end: End };
type End =
  | { kind: "test"; id: number; cond: string; yes: Tree; no: Tree; input?: (main: boolean) => string; guard?: boolean }
  | { kind: "cut"; state: string; next: Tree }
  | { kind: "read"; after: (s: string) => string; proof: (s: string) => string; next: Tree }
  | { kind: "jump"; to: string; nums: string[]; loose: string[]; mem: Memory }
  | { kind: "exit"; answer: string; mem: Memory; depth?: number; failedDivision?: { verb: string; test: string } };

const substitute = (s: string, c: Context) => {
  let size = 0;
  return s.replace(/\b\w+\b/g, k => {
    const value = c.bind.get(k) ?? k;
    size += value.length;
    if (floatTerms && size > 1000000) fail("expanded expression exceeds one million characters");
    return value;
  });
};
const actualState = (s: string, c: Context) => substitute(s, c)
  .replace("(record w { below = [] })", "w")
  .replace(/\bdest\b/g, "a.front.p").replace(/\bsrc\b/g, "b.front.p")
  .replace(/\bmemA\b/g, "a.mem.p").replace(/\bmemB\b/g, "b.mem.p");
const track = (c: Context, j: number) => {
  const m = c.mem;
  if (dual) return { xs: j ? m.right! : m.value, has: `${m.has}.${j}`, a: names[j]! };
  return j === 0 ? { xs: m.value, has: m.heap === "w.heap" ? "initial_a" : `${m.has}.0`, a: "a" } :
    { xs: `(cond same ${m.value} ys)`, has: `(source a b same ${m.value} ys w.heap ${m.heap} link ${m.has})`, a: "b" };
};
const outcomes = new Set<string>();
let vectorReturn: boolean | undefined;
let returnType: string | undefined;
let returnedRef: string | undefined;
// Save the caller at entry to the loop helper. A back edge belongs to
// the helper only, even if the wrapper uses the same statement number.
let wrapper: { depth: number; probe: string; params: string[]; real: string } | undefined;
// The optional lookahead ends at the first non-test. A split on a
// symbolic test leaves an elim with one normal form for each result.
function unpack(batch: T): [number, T, number, T?] {
  const [steps, depth, mark, next] = batch.args;
  if (!steps || !depth || !mark || lit(steps) === undefined || lit(depth) === undefined)
    fail("scan stuck: " + shape(batch).slice(0, 160));
  if (batch.op === "leaf") return [Number(steps.op), mark, Number(depth.op)];
  if (batch.op === "calling_at" && next?.op === "invoke")
    return [Number(steps.op), { op: "invoke", args: [...next.args, mark] }, Number(depth.op)];
  if (batch.op === "split_at" && next)
    return [Number(steps.op), { op: "test", args: [mark] }, Number(depth.op), next];
  fail("unknown scan result: " + batch.op);
}
let batchSize = 8;
const batches = new Map<string, T>();
function batchQuestion(body: string) {
  if (!splitScan) return ask(body);
  const earlier = batches.get(body);
  if (earlier) return earlier;
  const result = ask(body);
  batches.set(body, result);
  return result;
}
// Checkpoints do not carry a second copy of the program. A method object
// selects a candidate body. The equality for this piece checks the choice.
function snapshot(stack: T, depth: number) {
  const frames = items(stack);
  if (!depth || frames.length !== depth) fail("incomplete stack at checkpoint");
  return list(frames.map(f => {
    const [method, ...fields] = f.args;
    const ref = method?.args[0], obj = ref?.args[0];
    if (f.op !== "saved" || method?.op !== "some" || ref?.op !== "start" || !obj || lit(obj) === undefined)
      fail("checkpoint without a recorded method");
    return terms("resume_frame image", String(methodEvent(obj.op)), obj.op, ...fields.map(v => show(nice(v), true)));
  }));
}

const stride = 32;
// We can rebuild ordinary call frames over the original caller. A loop
// head instead has unknown SSA cells. Keep the existing proof there and
// after changes to the caller's heap or maker.
const canCut = (c: Context) => !c.root && !box && !windowed && !c.mem.objects && c.mem.heap === "w.heap";
function scan(c: Context, first: boolean): [number, T, number, T?] {
  if (c.ahead && c.ahead.op !== "pending") return unpack(c.ahead);
  const h = c.root;
  const extra = h && wrapper ? [...words, ...wrapper.params] : [];
  const params = terms("(w : Rest)", h ? atParams(h) : terms("(g : Frame)", paramsOf),
    h && wrapper ? terms("(g : Frame)", paramsOf, group(wrapper.params, "ℕ")) : "",
    group(["dest", "src", "addr", "memA", "memB", "localA", "localB"], "Ref"), group([...c.bind.keys()], "ℕ"));
  const vars = terms("w", h ? atVars(h) : terms("g", ...words), h && wrapper ? "g" : "", ...extra, "dest src addr memA memB localA localB", ...c.bind.keys());
  const seeking = job.loopLine && !wrapper;
  const fs = seeking ? list([loopNumber]) : candidates && !wrapper ? list(candidates.ids) : "[]";
  if (batchTests) {
    const run = splitScan ? `bounded true ${canCut(c) ? Math.min(stride, c.remaining ?? 650) : 650}` : "branches_with";
    const batch = () => unpack(batchQuestion(`${h?.def ?? ""}
abbrev question : ${params} → Batch
question ${vars} = ${run} ${floatTerms} without_method ${batchSize} ${!first} ${c.depth} ${wrapper?.depth ?? 1} ${list(seeking ? [] : heads)} ${list(keep)} ${fs} (${c.state})
`));
    // A single path can fit where the tree of its continuations cannot.
    // Retry only a resource refusal. Keep the smaller queries from here on.
    try { return batch(); } catch (e) {
      if (!(e instanceof ScanLimit) || batchSize === 1) throw e;
      batchSize = 1;
      return batch();
    }
  }
  return query(`${h?.def ?? ""}
abbrev question : ${params} → ℕ × ℕ × Mark
question ${vars} = scan 650 ${!first} 0 ${c.depth} ${wrapper?.depth ?? 1} ${list(seeking ? [] : heads)} ${list(keep)} ${fs} (${c.state})
`);
}

function explore(c: Context, first = true, count = 0, level = 0): Tree {
  if (questions > 240 || level > 120)
    fail(`too many paths or pauses (${questions} queries, depth ${level})`);
  const [k, event, depth, next] = scan(c, first);
  if (process.env.TRACE && splitScan) console.error("scan", k, depth, event.op);
  const remaining = (c.remaining ?? 650) - k;
  c = { ...c, depth, ahead: undefined, remaining: undefined };
  const [x, y, z] = event.args as [T, T, T];
  const here = `(moved ${k} (${c.state}))`;
  const moves = count + k, m = c.mem;
  const advance = (state: string, mem = m) => explore({ ...c, state, mem }, false, moves + 1, level + 1);
  const resume = (state: string, after: (s: string) => string, proof: (s: string) => string, mem = m): Tree => ({
    moves: moves + 1, end: { kind: "read", after, proof, next: explore({ ...c, state, mem }, false, 0, level + 1) },
  });
  const load = (probe: string, real: string, fact: string) => resume(`after_read ${here} ${probe}`,
    s => `after_read ${s} ${real}`, s => `reading ${s} (todo ${s}) ${real} ${fact}`);
  const val = (v: string) => `(some (some (${v})))`;
  const name = (value: string) => {
    const key = "num_" + c.bind.size;
    c.bind.set(key, value);
    return key;
  };
  switch (event.op) {
    case "pause_at": {
      if (!splitScan || !canCut(c) || remaining <= 0) fail("scan exhausted its move budget");
      const stack = snapshot(x, depth);
      const state = `resume_stack image (record w { below = [] }) g ${stack}`;
      const real = actualState(state, c);
      return { moves, end: { kind: "cut", state: real, next: explore({ ...c, state, remaining }, false, 0, level) } };
    }
    case "divide_at": {
      const operands = event.args.slice(2).map(v => substitute(show(nice(v), true), c));
      const op = terms(x.op, ...operands);
      const ty = show(y, true);
      const cond = "division_ok " + op;
      const word = `(division_word ${op})`;
      const value = `(bits ${ty} ${word})`;
      const verb = `(division_verb ${value})`;
      const state = `after_value ${here} (bits ${ty} ${name(word)})`;
      outcomes.add("raised_value");
      const known = c.facts.get(cond);
      const proof = known?.proof ?? `test′${level}`;
      const facts = new Map(c.facts).set(cond, { truth: true, proof });
      const yes: Tree = { moves: 1, end: {
        kind: "read", after: s => `after_value ${s} ${value}`,
        proof: s => `ap (λ b′. doing ${s} (${verb} b′)) ${proof}`,
        next: explore({ ...c, state, facts }, false, 0, level + 1),
      }};
      if (known?.truth) return { ...yes, moves: moves + 1 };
      // A failure stops before unwinding. It spends no move here.
      const no: Tree = { moves: 0, end: { kind: "exit", depth, mem: m,
        answer: "raised_value (struct DivideError empty)", failedDivision: { verb, test: `test′${level}` } }};
      return { moves, end: { kind: "test", cond, yes, no, guard: true, id: level } };
    }
    case "invoke": {
      if ((!job.loopLine && !candidates) || wrapper || !vec) fail("unsupported wrapper arguments");
      // An intermediate wrapper may have the same function name. The
      // scan supplies the callee slots up to and including its last argument.
      const helper = candidates ? candidates.byObject.get(Number(y?.op)) : entryLayout;
      if (!helper || (candidates && !carriesVector(x)) || items(x).length !== helper.loopArity)
        return explore({ ...c, depth: depth + 1, state: `moved 1 ${here}` }, false, moves + 1, level + 1);
      ({ heads, keep, label, method, specialized } = helper);
      N = helper.code.length;
      const frame = `rest_of (moved 1 ${here})`;
      const real = actualState(frame, c);
      wrapper = { depth: depth + 1, probe: frame.replaceAll("num_", "outer_"),
        params: [...c.bind.keys()].map(x => x.replace("num_", "outer_")), real };
      return explore({ ...c, depth: depth + 1, state: `moved 1 ${here}` }, false, moves + 1, level + 1);
    }
    case "missing": {
      const n = x.op === "named" ? x.args[0]?.op : undefined;
      const ty = n && image.split("\n").find(l => l.endsWith(` = named ${n} empty`))?.split(" = ")[0];
      return fail("missing method in image, no matching rc1 refusal for " + (ty ?? shape(x).slice(0, 100)));
    }
    case "refused":
      return fail("definition stopped: " + new TextDecoder().decode(Uint8Array.from(items(x), b => Number(b.op))));
    case "float_at":
    case "test": {
      let cond: string;
      if (event.op === "float_at") {
        const operands = items(z);
        if (operands.every(v => v.op === "typ" || v.op === "bits" && lit(v.args[1]!) !== undefined))
          return advance(`moved 1 ${here}`);
        const vs = list(operands.map(v => show(nice(v))));
        if (process.env.TRACE) console.error("float", x.op, vs.slice(0, 150));
        if (shape(y) !== "named(12,empty)" || operands[0]?.op === "typ") {
          // Only the scan gets a fresh name. The equation uses the actual
          // word, and the proof replays the original move at this site.
          const value = name(substitute(`(fp_word image.defs ${x.op} ${vs})`, c));
          return advance(`after_value ${here} (bits ${show(y, true)} ${value})`);
        }
        cond = substitute(`fp_test ${x.op} ${vs}`, c);
      } else {
        if (lit(x) !== undefined) {
          c.ahead = next;
          return advance(`moved 1 ${here}`);
        }
        const t = nice(x);
        if (t.op !== "cond" || shape(t.args[1]!) !== "1" || shape(t.args[2]!) !== "0") fail("unknown test " + shape(t).slice(0, 180));
        cond = substitute(show(t.args[0]!), c);
      }
      // Reuse a decision only when its entire substituted expression
      // matches. Replay still has to justify the move by the earlier proof.
      const known = c.facts.get(cond);
      if (splitScan && known && objectMode()) {
        const b = known.truth;
        return resume(`after_test ${here} ${b}`, s => `after_test ${s} ${b}`, s => `ap (after_test ${s}) ${known.proof}`);
      }
      const child = (b: boolean) => {
        const facts = new Map(c.facts);
        facts.set(cond, { truth: b, proof: `test′${level}` });
        const ahead = next?.op === "elim" ? next.args.slice(1).find(a => a.op === String(b))?.args[0] : undefined;
        return explore({ ...c, facts, ahead, bind: new Map(c.bind), state: `after_test ${here} ${b}` }, false, 0, level + 1);
      };
      return { moves: moves + 1, end: { kind: "test", cond, yes: child(true), no: child(false), id: level } };
    }
    case "create": {
      if (box || vec) fail("cannot allocate beside a caller object or a box carried around a loop");
      const cells = items(z);
      const words = cells.every(v => v.op === "some" && v.args[0]?.op === "bits" && shape(v.args[0].args[0]!) === "named(16,empty)");
      const probes = words ? undefined : cells.map(v => show(nice(v), true));
      const xs = (probes ?? cells.map(v => word(v.args[0]!))).map(s => substitute(s, c));
      if (probes || c.root || !heads.length || xs.length !== 1) {
        history = true;
        const next = allocate(m, show(x, true), substitute(show(nice(y), true), c), xs, probes);
        return advance(`assume_name ${here} ${next.objects.length === 1 ? "localA" : "localB"}`, { ...m, ...next });
      }
      const init = xs[0]!;
      box = { ty: show(x, true), size: show(y) };
      return advance(`assume_name ${here} addr`, {
        value: init, heap: `(allocated w ${box.size} ${box.ty} ${init})`,
        has: `(initial w ${box.size} ${box.ty} ${init})`,
      });
    }
    case "read_at": {
      if (x.op === "start" && lit(x.args[0]!) !== undefined && lit(y) !== undefined) {
        if (m.objects || m.heap !== "w.heap" || local()) fail("recorded read after a heap change");
        const r = x.args[0]!.op;
        installed.add(r);
        const v = `(recorded image ${r} ${y.op})`;
        return load(v, v, `(ap (field ${y.op}) obj${r})`);
      }
      if (m.objects) {
        const { value, probe, proof } = lookup(m, x.op, Number(y.op));
        if (probe) return load(`(some ${probe})`, `(some ${value})`, proof);
        return load(val("i " + name(value)), val("i " + value), proof);
      }
      if (x.op === "addr" && box && y.op === "0")
        return load(val("i " + name(m.value)), val("i " + m.value), `(first ${box.ty} ${loc()} ${m.value} w.heap ${m.heap} ${m.has}${local() ? ".0" : ""})`);
      const j = refNames.indexOf(x.op);
      if (!vec || j < 0) fail("unknown read " + shape(event));
      const { xs, has, a } = track(c, j);
      const header = windowed ? has + ".0" : has;
      if (y.op === "1") return load(val("tuple " + name(`(len ${xs})`)), val(`tuple (len ${xs})`), `(size_is ${a} ${xs} ${m.heap} ${header})`);
      if (y.op === "0") return load(val(`element_at ${j ? "memB" : "memA"} 0`), val(`element_at ${a}.mem.p ${windowed ? apply("offset", a) : "0"}`), `(mem_is ${a} ${xs} ${m.heap} ${header})`);
      return fail("unsupported header field");
    }
    case "write_at": {
      if (m.objects && z.op === "some") {
        const next = store(m, x.op, Number(y.op), substitute(word(z.args[0]!), c));
        return advance(`moved 1 ${here}`, { ...m, ...next });
      }
      if (x.op !== "addr" || !box || y.op !== "0" || z.op !== "some") fail("unknown write " + shape(event));
      const v = substitute(word(z.args[0]!), c);
      return advance(`moved 1 ${here}`, {
        value: v, heap: `(write ${loc()}.p 0 ${v} ${m.heap})`,
        has: `(${local() ? "replaced" : "updated"} ${box.ty} ${loc()} ${m.value} ${v} w.heap ${m.heap} ${m.has})`,
      });
    }
    case "access": {
      const j = ["memA", "memB"].indexOf(x.op);
      if (!vec || j < 0) fail("unknown Memory");
      const vs = items(y);
      const { xs, has, a } = track(c, j);
      const item = vs[1]!;
      if (item.op === "ref") fail("the ordinary path generator cannot read Memory capacity here. Use a checked growth rule for this call site");
      if (item.op !== "item") fail("expected a MemoryRef");
      const fresh = vs.length === 4 && vs[2]!.op === "bits";
      const raw = fresh ? word(vs[2]!) : show(nice(item.args[2]!), true);
      // On a closed word AnTT computes both the offset and the successor in ltb.
      const rawIndex = !fresh ? raw : /^\d+$/.test(raw) ? String(BigInt.asUintN(64, BigInt(raw) - 1n)) : apply("sub", raw, "1");
      const index = substitute(rawIndex, c);
      // The probe uses logical indices. Only the replay touches physical slots.
      const slot = windowed ? apply("slot", a, index) : index;
      const cond = /^\d+$/.test(index) ? `leb ${BigInt(index) + 1n} (len ${xs})` : `ltb ${index} (len ${xs})`;
      const fact = c.facts.get(cond);
      let e = fact?.truth ? fact.proof : undefined;
      // A singleton test also justifies the first element. Have AnTT
      // derive the inequality in the successful branch.
      if (!e && index === "0") {
        const single = c.facts.get(`cond (eqb (len ${xs}) 1) true false`);
        if (single?.truth) e = `(grind only (${single.proof}))`;
      }
      if (!e) fail(`no successful check for ${cond}, saw ${[...c.facts.keys()]}`);
      if (fresh) return resume(`after_value ${here} (element_at ${x.op} ${rawIndex})`,
        s => `after_value ${s} (element_at ${a}.mem.p ${slot})`,
        s => `point ${a} ${xs} ${s} ${has} ${substitute(raw, c)} ${e}`);
      if (vs.length === 4) {
        if (windowed && image.includes("typeof⟨memoryref_isassigned⟩ = named ") &&
            shape(vs[0]!) === `struct(named(${id("memoryref_isassigned")},empty),empty)`)
          return resume(`after_test ${here} true`, s => `after_test ${s} true`,
            s => `assigned ${a} ${xs} ${s} ${has} ${index} ${e}`);
        const value = `(get_word ${xs} ${index})`;
        return resume(`after_value ${here} (i ${name(value)})`, s => `after_value ${s} (i ${value})`,
          s => `fetch ${a} ${xs} ${s} ${has} ${index} ${e}`);
      }
      if (vs.length !== 5) fail("expected a vector store");
      if (j && !dual) throw needBoth;
      writes = true;
      const rawVal = word(vs[2]!);
      const v = substitute(rawVal, c);
      const saved = apply("set", xs, index, v);
      const heap = apply("write", a + ".mem.p", slot, v, m.heap);
      return resume(`doing ${here} (storing ${x.op} ${rawIndex} ${rawVal})`,
        s => `doing ${s} (storing ${a}.mem.p ${slot} ${v})`,
        s => `save ${a} ${xs} ${s} ${has} ${index} ${v} ${e}`, dual ? {
          value: j ? apply("cond same", saved, m.value) : saved,
          right: j ? saved : apply("cond same", saved, m.right!), heap,
          has: apply(j ? "on_right" : "on_left", "a b same", m.value, m.right!, "w.heap", m.heap, index, v, m.has, e),
        } : {
          value: saved, heap,
          has: `(set_word a ${xs} w.heap ${m.heap} ${index} ${v} ${m.has} ${e})`,
        });
    }
    case "jump": {
      const pc = Number(x.op), slots = items(y), live = items(z);
      const h = register(pc, slots, live);
      if (loopOnly && !c.root) throw firstVisit;
      const nums: string[] = [], loose: string[] = [];
      h.slots.forEach((slot, i) => {
        const actual = slots[i]!;
        if (slot.op === "none") loose.push(substitute(show(nice(actual), true), c));
        else fields(slot, "", nums, actual);
      });
      h.live.forEach((cell, i) => fields(cell, "", nums, live[i]!));
      return { moves, end: { kind: "jump", to: h.key, nums: nums.map(v => substitute(v, c)), loose, mem: m } };
    }
    case "result": {
      let answer: string;
      const j = x.op === "ref" ? refNames.indexOf(x.args[1]!.op) : -1;
      const destination = vec && j >= 0;
      if (x.op === "ref" && !destination)
        fail("only an input vector can be returned by reference. Return a word field to keep a box local.");
      if (j === 1 && !dual) throw needBoth;
      if (vectorReturn !== undefined && (vectorReturn !== destination || (destination && returnedRef !== names[j])))
        fail("mixed vector or word returns");
      if (destination) returnedRef = names[j];
      vectorReturn = destination;
      if (destination) {
        answer = `returned ${m.value}`;
      } else if (box || vec) {
        const ty = x.op === "bits" && shape(x.args[0]!) === "named(12,empty)" ? "Bool" : "ℕ";
        if (returnType && ty !== returnType) fail("mixed Bool and Int64 results");
        returnType = ty;
        const n = ty === "Bool" ? lit(x.args[1]!) : undefined;
        answer = terms("returned", n === 0n ? "false" : n === 1n ? "true" : substitute(word(x), c), box ? m.value : "");
      }
      else if (x.op === "bits" && shape(x.args[0]!) === "named(16,empty)") answer = `i ${substitute(word(x), c)}`;
      else {
        returnType = "Val";
        answer = substitute(show(nice(x)), c);
      }
      return { moves: moves + 1, end: { kind: "exit", mem: m, answer } };
    }
    case "raised": {
      if (y.op === "bits" && shape(y.args[0]!) === "named(16,empty)") {
        outcomes.add("thrown");
        return { moves, end: { kind: "exit", mem: m, depth, answer: `thrown ${substitute(word(y), c)}` } };
      }
      const values = y.args[1];
      const ref = values?.args[0];
      const j = refNames.indexOf(ref?.args[1]?.op ?? "");
      const tuple = values?.args[1]?.args[0];
      if (!vec || j < 0 || !tuple || shape(y.args[0]!) !== "named(56,empty)") {
        // A self-contained exception needs no new decoding rule. Keep
        // its type and fields, including values read from the input.
        if (y.op !== "struct" || !portable(y))
          fail("exception needs a word, a vector bounds error or fields with stable names: " + shape(y).slice(0, 120));
        outcomes.add("raised_value");
        return { moves, end: { kind: "exit", mem: m, depth: Number(x.op),
          answer: "raised_value " + substitute(show(nice(y), true), c) } };
      }
      const scalar = tuple.op === "bits";
      const index = substitute(word(scalar ? tuple : tuple.args[1]!.args[0]!), c);
      const which = (scalar ? "scalar_" : "bounds_") + names[j];
      outcomes.add(which);
      return { moves, end: { kind: "exit", mem: m, depth: Number(x.op), answer: `${which} ${index}` } };
    }
    default: return fail(`cannot advance past ${shape(event).slice(0, 160)}`);
  }
}

// A direct gotoifnot on a Bool slot has no preceding Boolean result for
// scan to stop at. Split these inputs at the call itself. The zero-move
// edge changes just that argument, justified by the case equation.
function entryPath(choices: Choices = {}, level = 0): Tree {
  const arg = scalars.filter(a => a.kind === "bool")[level];
  if (arg) {
    const child = (b: string) => entryPath({ ...choices, [arg.name]: b }, level + 1);
    const input = (main: boolean) => {
      const args = { ...choices, [arg.name]: "choice′" };
      const start = main ? `start ${number} ${argList(false, args)}` : call(false, args);
      return `(λ (choice′ : Bool). ${start})`;
    };
    return { moves: 0, end: { kind: "test", id: level, cond: arg.name, yes: child("true"), no: child("false"), input } };
  }
  return explore({
    depth: 0, state: call(true, choices), bind: new Map(), facts: new Map(),
    mem: { heap: "w.heap", value: vec ? "xs0" : boxes.length ? "r0" : "[]",
      right: "(cond same xs0 ys)", has: dual ? "initial_a" : "(initial_a, λ q d. refl)" },
  }, true, 0, level);
}

function discover(): Tree | undefined {
  let entry: Tree | undefined;
  try {
    entry = entryPath();
    if (loopOnly) fail("no visit to a loop head");
  } catch (e) {
    if (e !== firstVisit) throw e;
  }
  for (const h of found.values()) {
    h.tree = explore({
      depth: wrapper?.depth ?? 1, root: h, bind: new Map(), facts: new Map(),
      state: terms(`at${h.key} (${wrapper?.probe ?? "record w { below = [] }"})`, ...addresses(), atVars(h)),
      mem: { heap: "heap", value: vec ? "xs" : box ? "r" : "past", right: "zs", has: "holds" },
    });
  }
  return entry;
}

// The same path tree is read twice, first as a plain function and then as
// a proof by induction on its fuel. Reads never spend fuel. A head does.
const objectMode = () => box || vec || history || outcomes.size > 0;
const type = () => objectMode() ? "Answer" : "Val";
const answer = (e: Extract<End, { kind: "exit" }>) => {
  const text = !objectMode() ? e.answer : returnType === "Val" && !e.depth
    ? `returned (${e.answer})` : e.answer.replace(/^i /, "returned ");
  return terms(text, history || (writes && (e.depth || !vectorReturn)) || (box && e.depth) ? e.mem.value : "", dual ? e.mem.right! : "");
};
const contents = (v: string, right = "zs") => dual ? terms(v, right, "same") : vec ? terms(v, two ? "ys same" : "") : box || history ? v : "";
const current = () => vec ? "xs" : history ? "past" : "r";
const logicalParams = (h: Head) => terms(group(h.nums, "ℕ"), vec
  ? group(two ? ["xs", dual ? "zs" : "ys"] : ["xs"], "List ℕ") + (two ? " (same : Bool)" : "") : box ? "(r : ℕ)" : history ? "(past : List Change)" : "");
function plain(t: Tree, fuel: string): string {
  const e = t.end;
  switch (e.kind) {
    case "cut":
    case "read": return plain(e.next, fuel);
    case "test": return `cond (${e.cond}) (${plain(e.yes, fuel)}) (${plain(e.no, fuel)})`;
    case "jump": return terms(`from${e.to}`, fuel, ...e.nums, contents(e.mem.value, e.mem.right));
    case "exit": return `some (${answer(e)})`;
  }
}

const postArgs = () => terms("w g", (vec ? names.slice(0, vectors.length) : boxes.length ? ["loc"] : []).join(" "), dual ? "same" : "");
const post = () => apply("Post", postArgs());
const invariant = (value: string, heap: string) => dual ? `Both a b same ${value} ${value === "out" ? "other" : "zs"} w.heap ${heap}` : box ? `${local() ? "Extra" : "Holds"} ${box.ty} ${loc()} ${value} w.heap ${heap}` : `Tracks a ${value} w.heap ${heap}`;
const mutates = () => writes || dual || !!box;
const output = (s: string) => mutates() ? `(h : Map Obj) × ${invariant(vec ? "out" : "last", "h")} × (${s})` : s;
const outRest = () => history ? "(replay w log)" : mutates() ? apply("with_heap", "h", caller()) : "w";
function answerDef() {
  if (!objectMode()) return "";
  return `pub data Answer : Type 0 where
  returned : ${history ? (returnType ?? "ℕ") + " → List Change" : vectorReturn ? "List ℕ" : (returnType ?? "ℕ") + (box ? " → ℕ" : writes ? " → List ℕ" : "")} → ${dual ? "List ℕ → " : ""}Answer
${[...outcomes].map(k => `  ${k} : ${k === "raised_value" ? "Val" : "ℕ"} → ${history ? "List Change → " : box ? "ℕ → " : writes ? "List ℕ → " : ""}${dual ? "List ℕ → " : ""}Answer\n`).join("")}`;
}
function postDef() {
  const arg = history ? "returned n log" : box ? "returned n last" : vectorReturn ? "returned out" : writes ? "returned n out" : objectMode() ? "returned n" : "out";
  const val = vectorReturn ? `(vector_at ${returnedRef}.front.p)` : returnType === "Bool" ? "(bool n)" : !objectMode() ? "out" : returnType === "Val" ? "n" : "(i n)";
  return `abbrev pub Post : ${terms("(w : Rest) (g : Frame)", locations(), dual ? "(same : Bool)" : "")} → ${type()} → State → Type 0
Post ${postArgs()} ${objectMode() ? `(${arg}${dual ? " other" : ""})` : arg} s = ${output(`s ≡ got_back ${outRest()} g ${val}`)}
${[...outcomes].map(k =>
    `Post ${postArgs()} (${k} j${history ? " log" : box ? " last" : dual ? " out other" : writes ? " out" : ""}) s = ${output(`Throws image ${outRest()} g ${k === "raised_value" ? "j" : k === "thrown" ? "(i j)" : `(${k.split("_")[0]}_error ${k.slice(-1)}.front.p j)`} s`)}\n`
  ).join("")}`;
}
const heapArg = (heap: string) => mutates() ? heap : "w.heap";
function at(h: Head, mem: Memory, vars: string) {
  let w = inside();
  if (history) w = apply("resources", w, apply("replay", "w", mem.value));
  if (local()) w = apply("grown", w);
  if (mutates()) w = apply("with_heap", mem.heap, w);
  return apply(`at${h.key}`, w, ...refs(), vars);
}
function proofHead(h: Head, mem: Memory, vars: string) {
  return terms(vars, box || vec || history ? mem.value : "", dual ? mem.right! : "", mutates() ? mem.heap : "", box || vec ? mem.has : "");
}

// Count exactly the moves used by this path. Prefixes that run out of fuel
// have no postcondition. Only loop heads spend fuel.
function cost(node: Tree, fuel: string): string {
  const e = node.end, n = node.moves;
  switch (e.kind) {
    case "test": return `cond (${e.cond}) (${n} + (${cost(e.yes, fuel)})) (${n} + (${cost(e.no, fuel)}))`;
    case "cut":
    case "read": return `${n} + (${cost(e.next, fuel)})`;
    case "jump": return terms(`${n} + ticks${e.to}`, fuel, ...e.nums, contents(e.mem.value, e.mem.right));
    case "exit": return String(n);
  }
}

// Each equality checks only the stretch since the preceding boundary.
// The state itself is shut. Open it at its two neighbours, and use
// Paths.charge to transport the remaining postcondition through the cut.
const pieces: string[] = [];
function follow(node: Tree, fuel: string, n = 0, hyp = "eq", origin = call(false), prior = ""): string {
  const e = node.end;
  const s = `state′${n}`, t = `state′${n + 1}`, atMove = `(moved ${node.moves - 1} ${s})`;
  const step = (target: string, proof: string, ticks: string, rest: string) =>
    `let ${t} = ${target} in\ncharge ${post()} z ${s} ${node.moves} ${t} (${ticks}) (${proof}) (\n${indent(rest)})`;
  const actual = (target: string) => target.replaceAll(s, `(${origin})`);
  switch (e.kind) {
    case "cut": {
      const id = pieces.length, state = "checkpoint" + id, proof = "piece" + id;
      const target = terms(state, evars());
      pieces.push(`${state} : ${env()} → State
${target} = ${e.state}

${proof} : ${env()} → moved ${node.moves} (${origin}) ≡ ${target}
unfolding ${terms(prior, state)}
${proof} ${evars()} = refl
`);
      const rest = follow(e.next, fuel, n + 1, hyp, target, state);
      return step(target, terms(proof, evars()), cost(e.next, fuel), `unfold ${state} in (\n${indent(rest)})`);
    }
    case "test": {
      const branch = (b: boolean) => {
        const next = b ? e.yes : e.no;
        const after = e.input?.(false) ?? `after_test ${atMove}`;
        const target = e.guard ? `moved ${node.moves} ${s}` : `${after} ${b}`;
        const action = step(target, e.guard ? "refl" : `ap (${after}) test′${e.id}`, cost(next, fuel),
          follow(next, fuel, n + 1, `eq′${e.id}`, actual(target), prior));
        return `  (λ test′${e.id} eq′${e.id}.\n${indent(indent(action))})`;
      };
      const elapsed = (t: Tree) => `(${node.moves} + (${cost(t, fuel)}))`;
      return `fork ${post()} z ${s} (${e.cond}) (${plain(e.yes, fuel)}) (${plain(e.no, fuel)})
  ${elapsed(e.yes)} ${elapsed(e.no)}
${branch(true)}
${branch(false)}
  ${hyp}`;
    }
    case "read":
      return step(e.after(atMove), e.proof(atMove), cost(e.next, fuel), follow(e.next, fuel, n + 1, hyp, actual(e.after(atMove)), prior));
    case "jump": {
      const h = found.get(e.to)!;
      const vars = terms(...e.nums, ...e.loose, `(vals_of ${N} (moved ${node.moves} ${s}))`);
      const elapsed = terms(`ticks${e.to}`, fuel, ...e.nums, contents(e.mem.value, e.mem.right));
      return step(at(h, e.mem, vars), "refl", elapsed, `path${h.key} ${fuel} ${proofArgs()} ${proofHead(h, e.mem, vars)} z ${hyp}`);
    }
    case "exit": {
      const d = e.failedDivision;
      const verb = d ? `ap (λ b′. peeled image.defs (${d.verb} b′)) ${d.test}` : "refl";
      const move = d ? `ap (λ b′. doing ${s} (${d.verb} b′)) ${d.test}` : "refl";
      const last = e.depth ? `(upto ${e.depth} (task_of (moved ${node.moves} ${s})).stack, refl, ${verb}, ${move})` : "refl";
      const witness = mutates() ? `(${e.mem.heap}, ${e.mem.has}, ${last})` : last;
      return `arrive ${post()} z ${s} ${node.moves} (${answer(e)}) ${hyp}\n  ${witness}`;
    }
  }
}
function fromProof(h: Head, exact: boolean) {
  const v = current(), m = { value: v, heap: "heap", right: "zs", has: "holds" };
  const view = history ? "(past : List Change)" : box || vec ? terms(group(dual ? [v, "zs"] : [v], vec ? "List ℕ" : "ℕ"), mutates() ? "(heap : Map Obj)" : "", `(holds : ${invariant(v, heapArg("heap"))})`) : "";
  const start = at(h, m, atVars(h)), vars = terms(proofArgs(), proofHead(h, m, atVars(h)));
  const logical = terms("f", ...h.nums, contents(v));
  const args = `(f : ℕ) ${terms(proofEnv(), atParams(h), view)} (z : ${type()})\n    → from${h.key} ${logical} ≡ some z →`;
  if (!exact) return `pub from${h.key}_is : ${args} Runs ${post()} z ${start}
from${h.key}_is f ${vars} z eq = (ticks${h.key} ${logical}, path${h.key} f ${vars} z eq)\n`;
  return `pub path${h.key} : ${args} ${post()} z (moved (ticks${h.key} ${logical}) ${start})
path${h.key} zero ${vars} z eq = empty_case z eq
path${h.key} (suc f) ${vars} z eq =
  ${vec && !writes ? "let heap = w.heap in\n  " : ""}let state′0 = ${start} in
${indent(follow(h.tree!, "f"))}\n`;
}

// At top level the observation is stable. If it has already occurred by
// move k, k fuel suffices. Charge one move at the first edge of each visit.
function trackWord(node: Tree, debt: boolean, j = 0): string {
  const e = node.end, n = node.moves, s = "u" + j, t = "u" + (j + 1);
  const budget = debt ? "(suc k)" : "k";
  const through = (outcome: Tree, target: string, p: string, rest: string) => {
    if (debt && !n) fail("a loop visit needs at least one move");
    return `let ${t} = ${target} in\nR.through ${s} ${t} (${plain(outcome, "k")}) ${budget} k ${n} ${n - Number(debt)} (omega) (${p}) (\n${indent(rest)})`;
  };
  switch (e.kind) {
    case "cut": return trackWord({ moves: n + e.next.moves, end: e.next.end }, debt, j);
    case "test": {
      const arm = (b: boolean) => {
        const next = b ? e.yes : e.no;
        const after = e.input?.(true) ?? `after_test (moved ${n - 1} ${s})`;
        const step = through(next, `${after} ${b}`, `ap (${after}) e${j}`, trackWord(next, false, j + 1));
        return `  (λ e${j}.\n${indent(indent(step))})`;
      };
      return `R.test ${budget} ${s} (${e.cond}) (${plain(e.yes, "k")}) (${plain(e.no, "k")})\n${arm(true)}\n${arm(false)}`;
    }
    case "jump": {
      const vars = terms(...e.nums, ...e.loose, `(vals_of ${N} (moved ${n} ${s}))`);
      return through(node, `at${e.to} world ${vars}`, "refl", `loop${e.to} k ${vars}`);
    }
    case "exit": return `R.done ${s} (${e.answer}) ${budget} ${n} refl`;
    case "read": return fail("cannot compile a heap access as a word operation");
  }
}
function converse(entry: Tree, all: Head[]) {
  const start = "launched";
  const proofs = all.map(h => {
    const vars = atVars(h), state = `(at${h.key} world ${vars})`;
    return `loop${h.key} : (k : ℕ) ${atParams(h)} → R.Tracks k (from${h.key} k ${h.nums.join(" ")}) ${state}
loop${h.key} zero ${vars} = R.dry ${state} refl
loop${h.key} (suc k) ${vars} =
  let u0 = ${state} in
${indent(trackWord(h.tree!, true))}\n`;
  });
  return `-- Both directions at top level. A return by move k needs at most k fuel.
mod _ ${paramsOf} where
  abbrev pub launched : State
  launched = start ${number} ${argList(false)}

${all.length ? `  abbrev world : Rest
  world = rest_of (moved 1 ${start})
${indent(block(proofs))}` : ""}
  pub tracks : (k : ℕ) → R.Tracks k (plain k ${words.join(" ")}) ${start}
  tracks k =
    let u0 = ${start} in
${indent(indent(trackWord(entry, false)))}
`;
}

function build() {
  const signature = terms(locations(), paramsOf);
  const vars = terms(...names.slice(0, vectors.length), ...words);
  const choice = `elim (choose image.defs (now_in image) (each looked_up (fn ${number} ∷ ${argList(false)}))) [ runs j _ ↦ some j | _ ↦ none ]`;
  if (dispatch) {
    const selected = ask(`abbrev question : ${signature} → Option ℕ
question ${vars} = ${choice}
`);
    if (shape(selected) !== `some(${selectedEvent})`) fail(`dispatch expected event ${selectedEvent}, got ${shape(selected)}`);
  }
  let entry: Tree | undefined;
  try { entry = discover(); } catch (e) {
    if (e !== needBoth) throw e;
    dual = true;
    writes = true;
    vectorReturn = undefined;
    found.clear();
    outcomes.clear();
    entry = discover();
  }
  const all = [...found.values()];
  if (installed.size && all.length && (mutates() || history)) fail("recorded reads in loops need a read-only heap");
  const pureParams = terms(dataParams(), paramsOf), pureArgs = terms(...initial(), ...words);
  const machine = objectMode() ? `Runs ${post()} z` : "Back w g z";
  const equations = (count: boolean) => block(all.map(h => {
    const vars = terms(...h.nums, contents(current()));
    const name = (count ? "ticks" : "from") + h.key;
    return `${all.length > 1 ? "" : "abbrev "}pub ${name} : ℕ → ${logicalParams(h)} → ${count ? "ℕ" : "Option " + type()}
${name} zero ${vars} = ${count ? "0" : "none"}
${name} (suc f) ${vars} = ${count ? cost(h.tree!, "f") : plain(h.tree!, "f")}\n`;
  }), true);
  const loops = all.length ? `abbrev pub inside : ${env()} → Rest
inside ${evars()} = ${wrapper?.real ?? `rest_of (moved 1 (${call(false)}))`}
${all.map(h => h.def).join("\n")}
${block(all.map(h => fromProof(h, true)))}
${all.map(h => fromProof(h, false)).join("\n")}` : "";
  if (!entry) return `-- Only from the loop head. Entry and any early exits are left to the caller.
${answerDef()}
${equations(false)}
${equations(true)}
${postDef()}
${loops}`;
  const replay = follow(entry, "f");
  return `${dispatch ? `-- Dispatch in the image selects this event for every argument.
pub selected : ${signature} → ${choice} ≡ some ${selectedEvent}
selected ${vars} = refl

` : ""}-- The plain function. None means that the fuel ran out.
${answerDef()}
${equations(false)}
abbrev pub plain : ℕ → ${pureParams} → Option ${type()}
plain f ${pureArgs} = ${plain(entry, "f")}

-- Number of quiet moves along the successful path.
${equations(true)}
abbrev pub moves : ℕ → ${pureParams} → ℕ
moves f ${pureArgs} = ${cost(entry, "f")}

-- The caller's observation and the machine at each loop head.
${postDef()}
${loops}
${pieces.join("\n")}
pub measured : (f : ℕ) ${proofEnv()} (z : ${type()})
    → plain f ${pureArgs} ≡ some z → ${post()} z (moved (moves f ${pureArgs}) (${call(false)}))
measured f ${proofArgs()} z eq =
  let state′0 = ${call(false)} in
${indent(replay)}

pub computed : (f : ℕ) ${proofEnv()} (z : ${type()})
    → plain f ${pureArgs} ≡ some z → ${machine} (${call(false)})
computed f ${proofArgs()} z eq = (moves f ${pureArgs}, measured f ${proofArgs()} z eq)
${objectMode() || installed.size ? "" : "\n" + converse(entry, all)}`;
}
let writes = false;
generate(job.cuts || job.calls ? prefixes : build);
console.log(`${fun}: ${N} statements, ${found.size} loop head(s), ${questions} questions, checked in ${((performance.now() - began) / 1000).toFixed(1)} s`);
