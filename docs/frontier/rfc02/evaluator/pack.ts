// Pack the reachable part of a checked AnTT standalone print. No host evaluation.
// The lexer, binder parser and constructor argument parser are adapted from the
// earlier translation experiment. This is a reader for the printer's dialect.
// Usage: bun pack.ts CORE_FILE QUALIFIED_NAME OUT [SHARED_CORE]
import { readFileSync, writeFileSync, statSync } from "node:fs";

// ---- Terms
type Term =
  | { k: "var"; n: string } | { k: "glob"; n: string } | { k: "nat"; v: string } | { k: "str"; v: string } | { k: "type" }
  | { k: "lam"; ps: string[]; b: Term } | { k: "let"; n: string; e: Term; b: Term } | { k: "app"; f: Term; as: Term[] }
  | { k: "elim"; d: string } | { k: "rec"; fs: [string, Term][] } | { k: "proj"; e: Term; f: string };
type Tok = { t: string; q: boolean; tight: boolean };
const punctuation = "(){};=,:|[]λ→×.≤⊤↦⊔+";
const stop = new Set(["→", "×", ")", "}", ";", "=", ",", ":", "|", "in", "]", "↦", ".", "[", "≤", "⊔", "+"]);

function lex(s: string): Tok[] {
  const out: Tok[] = [];
  for (let i = 0; i < s.length;) {
    const c = s[i]!;
    if (/\s/.test(c)) { i++; continue; }
    const tight = i > 0 && !/[\s({]/.test(s[i - 1]!);
    let j = i + 1;
    if (c === '"') {
      while (j < s.length && s[j] !== '"') j += s[j] === "\\" ? 2 : 1;
      if (j >= s.length) throw Error("unterminated string");
      out.push({ t: s.slice(i + 1, j), q: true, tight });
      i = j + 1;
      continue;
    }
    if (c === "\\") {
      while (j < s.length && /[a-z]/.test(s[j]!)) j++;
    } else if (!punctuation.includes(c)) {
      while (j < s.length && !/[\s(){};=,:|\[\]λ→×.≤⊤↦⊔+"\\]/.test(s[j]!)) j++;
    }
    out.push({ t: s.slice(i, j), q: false, tight });
    i = j;
  }
  return out;
}

// Decode the checker's printed scalar escapes in one pass. In particular,
// a quoted backslash immediately before "u" stays a literal backslash.
function literal(s: string) {
  const escapes: Record<string,string> = { "0": "\0", n: "\n", t: "\t", r: "\r", "\\": "\\", '"': '"', "'": "'" };
  return s.replace(/\\(?:u\{([0-9a-fA-F]+)\}|(.))/gu, (_, hex, simple) => {
    if (hex !== undefined) return String.fromCodePoint(parseInt(hex, 16));
    if (escapes[simple] === undefined) throw Error("unsupported escape " + simple);
    return escapes[simple]!;
  });
}

class Parser {
  p = 0;
  locals: string[] = [];
  constructor(public ts: Tok[]) {}
  peek(o = 0) { return this.ts[this.p + o]; }
  is(t: string, o = 0) { const x = this.peek(o); return !!x && !x.q && x.t === t; }
  take() {
    const x = this.ts[this.p++];
    if (!x) throw Error("unexpected end of term");
    return x.t;
  }
  eat(t: string) {
    if (!this.is(t)) {
      const near = this.ts.slice(Math.max(0, this.p - 8), this.p + 6).map(x => x.t).join(" ");
      throw Error("expected " + t + " near " + near);
    }
    this.p++;
  }
  levels() {
    if (this.is("{") && !this.is("=", 2) && !this.is("}", 1)) {
      while (!this.is("}")) this.take();
      this.p++;
    }
  }
  lambda(): Term {
    this.p++;
    const ps: string[] = [];
    while (!this.is(".")) {
      if (this.is("(")) {
        this.p++;
        ps.push(this.take());
        let depth = 1;
        while (depth) {
          if (this.is("(")) depth++;
          if (this.is(")")) depth--;
          this.take();
        }
      } else if (this.is("{")) {
        while (!this.is("}")) this.take();
        this.p++;
      } else ps.push(this.take());
    }
    this.p++;
    this.locals.push(...ps);
    const b = this.term();
    this.locals.length -= ps.length;
    return b.k === "lam" ? { k: "lam", ps: ps.concat(b.ps), b: b.b } : { k: "lam", ps, b };
  }
  letTerm(): Term {
    this.p++;
    const n = this.take();
    if (this.is(":")) { this.p++; this.term(); }
    this.eat("=");
    const e = this.term();
    this.eat("in");
    this.locals.push(n);
    const b = this.term();
    this.locals.pop();
    // The printer often writes a single-use name for a recursor.
    // Move it under the lambda only if none of its free variables can be captured.
    if (e.k === "app" && e.f.k === "elim" && b.k === "lam" && b.b.k === "app" &&
        b.b.f.k === "var" && b.b.f.n === n && !b.ps.some(p => p === n || this.locals.includes(p)) &&
        b.b.as.every(a => a.k === "var" && a.n !== n)) {
      return { k: "lam", ps: b.ps, b: { k: "app", f: e.f, as: e.as.concat(b.b.as) } };
    }
    return { k: "let", n, e, b };
  }
  term(): Term {
    if (this.is("λ")) return this.lambda();
    if (this.is("let")) return this.letTerm();
    if (this.is("(") && this.is(":", 2)) {
      // Dependent function or pair type.
      this.p++;
      const n = this.take();
      this.p++;
      this.term();
      this.eat(")");
      if (!this.is("→") && !this.is("×")) throw Error("missing type after " + n);
      this.p++;
      this.locals.push(n);
      this.term();
      this.locals.pop();
      return { k: "type" };
    }
    if (this.is("the")) { this.p++; this.atom(); }
    const f = this.atom();
    const args: Term[] = [];
    while (this.atomStart()) {
      if (this.is("λ") || this.is("let")) { args.push(this.term()); break; }
      args.push(this.atom());
    }
    if (this.is("→") || this.is("×")) {
      this.p++; this.term();
      return { k: "type" };
    }
    if (!args.length || f.k === "type") return f;
    return f.k === "app" ? { k: "app", f: f.f, as: f.as.concat(args) } : { k: "app", f, as: args };
  }
  atomStart() {
    const x = this.peek();
    return x && (x.q || !stop.has(x.t));
  }
  atom(): Term {
    let r: Term;
    if (this.is("(")) {
      this.p++; r = this.term(); this.eat(")");
    } else if (this.is("\\nat")) {
      this.p++; r = { k: "nat", v: this.take() };
    } else if (this.is("\\string")) {
      this.p++; r = { k: "str", v: literal(this.take()) };
    } else if (this.is("\\char")) {
      this.p++;
      const scalar = literal(this.take());
      if ([...scalar].length !== 1) throw Error("bad character literal");
      r = { k:"app", f:{ k:"glob", n:CHAR }, as:[
        { k:"nat", v:String(scalar.codePointAt(0)) }, { k:"type" },
      ] };
    } else if (this.is("Type")) {
      this.p++;
      if (this.atomStart()) this.atom();
      r = { k: "type" };
    } else if (this.is("elim")) {
      this.p++; r = { k: "elim", d: this.take() }; this.levels();
    } else if (this.is("record")) {
      this.p++; this.eat("{");
      const fs: [string, Term][] = [];
      while (!this.is("}")) {
        const n = this.take();
        this.eat("=");
        fs.push([n, this.term()]);
        if (this.is(";")) this.p++;
      }
      this.p++; r = { k: "rec", fs };
    } else {
      const quoted = this.peek()?.q, n = this.take();
      if (!quoted && /^[{\\]/.test(n)) throw Error("unknown atom " + n);
      r = this.locals.includes(n) ? { k: "var", n } : { k: "glob", n };
      this.levels();
    }
    while (this.is(".") && this.peek()!.tight && this.peek(1)?.tight) {
      this.p++; r = { k: "proj", e: r, f: this.take() };
    }
    return r;
  }
}

// ---- Declarations
type Ctor = { n: string; tag: number; args: (null | { pre: number })[] };
type Data = { group: string[]; params: number; indices: number; ctors: Ctor[][] };

function arrows(ts: Tok[]): Tok[][] {
  const parts: Tok[][] = [[]];
  let depth = 0;
  for (const t of ts) {
    if (!t.q && "({[".includes(t.t)) depth++;
    if (!t.q && ")}]".includes(t.t)) depth--;
    if (!t.q && t.t === "→" && depth === 0) parts.push([]);
    else parts.at(-1)!.push(t);
  }
  return parts;
}

// A recursive field may take arguments before returning a value in the group.
function ctorArgs(s: string, group: string[]): Ctor["args"] {
  return arrows(lex(s)).slice(0, -1).map(p => {
    if (!p[0]!.q && p[0]!.t === "(") {
      p = p.slice(p[2] && !p[2].q && p[2].t === ":" ? 3 : 1, -1);
    }
    const parts = arrows(p), head = parts.at(-1)![0]!;
    return head.q && group.includes(head.t) ? { pre: parts.length - 1 } : null;
  });
}
const NAT = "Prim.Native.Nat.ℕ", CHAR = "Prim.Native.Char.char";
const NIL = "Prim.Native.String.[]", CONS = "Prim.Native.String.◌∷◌";
const native = new Map([
  "◌+◌", "◌-◌", "◌*◌", "◌/◌", "◌%◌", "◌^◌", "min", "max", "log2",
  "compare", "bit_and", "bit_or", "bit_xor", "suc"
].map((n, i) => ["Prim.Native.Nat." + n, i]));

// Optional acceleration after full application. I means exact identity,
// T means a small, completely encoded data tree. Keep every original body.
// Constructors whose last field is a rest that is worked out only as far as somebody looks. All other fields are
// worked out at once. A search returns its ways as such a chain, and working out all of them takes exponential time.
const lazyLast = new Set(["julia.Choice.way"]);
export const marks = new Map([
  ["julia.Lists.nth", "nth"],
  ["julia.Choice.choose", "IIT"],
  ["julia.Written.written_ty", "IIT"],
  ["julia.Types.super_of", "IT"],
  ["julia.Lists.upto", "III"],
  ["julia.Globals.resolve", "IIIT"],
  ["julia.Types.same_ty", "TT"],
  ["julia.Rivals.guarded_choice", "IIIIIT"],
]);

// The lookup does what these equations of `nth` say, without looking at them. So it stands in for this text only, and a definition with another `nth` runs its own.
const NTH = `λ A. let "nth.@elim" : "std.List.Defs.List" {ℓ} A → "Prim.Native.Nat.ℕ" → "std.Option.Option" {ℓ} A = elim "std.List.Defs.List" {ℓ, ℓ} A (λ x. "Prim.Native.Nat.ℕ" → "std.Option.Option" {ℓ} A) (λ n. "std.Option.none") (λ x xs hxs n. elim "Prim.Native.Nat.ℕ" {ℓ} (λ n'. "std.Option.Option" {ℓ} A) ("std.Option.some" x) (λ n' hn. hxs n') n) in λ x n. "nth.@elim" x n`;

type Entry = { source: string; parsed?: Term };
class Declarations {
  data: Map<string, Data>;
  ctors: Map<string, Ctor>;
  types: Set<string>;
  defs: Map<string, Entry>;

  constructor(path: string, shared?: Declarations) {
    this.data = new Map(shared?.data);
    this.ctors = new Map(shared?.ctors);
    this.types = new Set(shared?.types);
    this.defs = new Map(shared?.defs);
    for (const block of readFileSync(path, "utf8").trimEnd().split(/\n\n+/)) {
      if (!block || block.startsWith("symbol ")) continue;
      if (block.startsWith("data ")) {
        const [head, ...lines] = block.split("\n");
        const group = [...head!.matchAll(/(?:^data|\|) "([^"]+)"/g)].map(m => m[1]!);
        // Only binders before the top-level colon are parameters. Arrows
        // after it introduce indices, supplied after the case branches.
        // Mutual declarations either share the last type or give one per sort.
        const indices: number[] = [];
        let depth = 0, params = 0, sort = 0;
        for (const t of lex(head!)) {
          if (t.q) continue;
          if (t.t === "(") {
            if (!depth && indices[sort] === undefined) params++;
            depth++;
          }
          if (t.t === ")") depth--;
          if (depth) continue;
          if (t.t === "|") sort++;
          if (t.t === ":") indices[sort] = 0;
          if (t.t === "→") indices[sort] = indices[sort]! + 1;
        }
        const ctors: Ctor[][] = group.map(() => []);
        for (const line of lines) {
          const [, name, type] = line.match(/^\s+"([^"]+)"[^:]* : (.*)$/)!;
          const result = arrows(lex(type!)).at(-1)![0]!.t;
          const g = group.length === 1 ? 0 : group.indexOf(result);
          if (g < 0) throw Error("constructor result " + line);
          const c = { n: name!, args: ctorArgs(type!, group), tag: 0 };
          ctors[g]!.push(c);
        }
        ctors.flat().forEach((c, tag) => { c.tag = tag; this.ctors.set(c.n, c); });
        group.forEach((d,i) => {
          const count = indices[i] ?? indices.at(-1);
          if (!Number.isInteger(count)) throw Error("bad index telescope " + d);
          this.data.set(d, { group, params, indices: count!, ctors });
          this.types.add(d);
        });
        continue;
      }
      if (block.startsWith("record ")) { this.types.add(block.match(/^record "([^"]+)"/)![1]!); continue; }
      if (block.startsWith("sealed ")) {
        const n = block.match(/^sealed "([^"]+)"/)![1]!;
        if (!native.has(n)) throw Error("unknown sealed operation " + n);
        continue;
      }
      const m = block.match(/^"([^"]+)"[^:]* : (.*)\n"[^"]+" = ([\s\S]*)$/);
      if (!m) throw Error("declaration " + block.slice(0, 150));
      if (/(^|→ )Type [^→]*$/.test(m[2]!)) this.types.add(m[1]!);
      else this.closed(m[1]!, m[3]!);
    }
  }

  // Long list literals can exceed the parser's call stack. Name closed
  // subexpressions at intervals, never crossing a binder. Ignore quoted text.
  closed(n: string, s: string) {
    if (s.length > 5000 && !/λ|\blet |→|×/.test(s)) {
      const parts: string[] = [];
      let prefix = "";
      let start = 0, depth = 0, serial = 0;
      for (let i = 0; i < s.length; i++) {
        if (s[i] === '"') {
          while (++i < s.length && s[i] !== '"') if (s[i] === "\\") i++;
        } else if (s[i] === "(" && ++depth % 160 === 0) {
          parts.push(prefix + s.slice(start, i)); start = i + 1; prefix = "";
        } else if (s[i] === ")" && depth-- % 160 === 0) {
          const name = "\0" + n + "." + ++serial;
          this.defs.set(name, { source: prefix + s.slice(start, i) });
          prefix = parts.pop()! + '"' + name + '"';
          start = i + 1;
        }
      }
      if (depth !== 0) throw Error("unbalanced literal " + n);
      s = prefix + s.slice(start);
    }
    this.defs.set(n, { source: s });
  }

  term(n: string) {
    const d = this.defs.get(n);
    if (!d) throw Error("no definition of " + n);
    if (!d.parsed) {
      const p = new Parser(lex(d.source));
      d.parsed = p.term();
      if (p.peek()) throw Error("trailing token " + p.peek()!.t);
    }
    return d.parsed;
  }
}

// Positive references have tags 01 (natural), 10 (global), 11 (local from
// the end). Store offsets as negative positions until the final relocation.
const SMALL = 0x40000000, GLOBAL = 0x80000000, LOCAL = 0xc0000000;
type Binder = { name: string; used: boolean };
type Env = Binder[];
const binders = (ps: string[]) => ps.map(name => ({ name, used: false }));
function intern(map: Map<string, number>, name: string) {
  const old = map.get(name);
  if (old !== undefined) return old;
  const id = map.size;
  map.set(name, id);
  return id;
}

class Code {
  private below = false;
  code: number[] = [];
  globals = new Map<string, number>();
  values: number[] = [];
  ctors = new Map<string, number>();
  meta: number[] = [];
  fields = new Map<string, number>();

  constructor(public src: Declarations) {
    for (const c of src.ctors.values()) {
      if (c.args.length > 4096) throw Error("constructor arity " + c.n);
      this.ctors.set(c.n, this.ctors.size);
      this.meta.push(this.emit(c.tag, c.args.length));
    }
  }
  emit(...words: number[]) {
    const ref = -this.code.length - 1;
    for (const word of words) this.code.push(word);
    return ref;
  }
  record(fs: [string, Term][], env: Env) {
    if (fs.length > 4096) throw Error("record arity");
    const names = fs.map(([f]) => f);
    const id = intern(this.ctors, "#record:" + names.join(","));
    if (id === this.meta.length) this.meta.push(this.emit(0, fs.length, ...names.map(n => intern(this.fields, n))));
    // Structural recursion tables are internal. Delay their fields until
    // projection, including recursive hypotheses that may never be used.
    const lazy = this.below && names.length > 0 && names.every(f => /^\d+$/.test(f));
    return this.emit(lazy ? 12 : 4, id, ...fs.map(([, t]) => this.expr(t, env)));
  }
  constant(name: string, compile: () => number) {
    const id = intern(this.globals, name);
    if (this.values[id] === undefined) this.values[id] = compile();
    return GLOBAL + id;
  }
  string(s: string) {
    return this.constant("#string:" + s, () => {
      const chars = [...s];
      const char = this.ctors.get(CHAR), cons = this.ctors.get(CONS);
      if (char === undefined || cons === undefined || !this.ctors.has(NIL)) throw Error("missing native string declarations");
      let tail = this.global(NIL);
      for (let i = chars.length - 1; i >= 0; i--) {
        const c = this.emit(4, char, SMALL + chars[i]!.codePointAt(0)!, SMALL);
        tail = this.emit(4, cons, c, tail);
      }
      return tail;
    });
  }
  global(n: string) {
    if (this.src.types.has(n) || n === "Prim.Native.Nat.zero") return SMALL;
    if (n === "Prim.tt") return this.constant(n, () => this.record([], []));
    const arity = this.arity(n);
    if (arity !== undefined) return this.constant(n, () => {
      const vs = Array.from({ length: arity }, (_, i) => LOCAL + arity - 1 - i);
      const body = this.build(n, vs);
      return arity ? this.emit(1, arity, body) : body;
    });
    return GLOBAL + intern(this.globals, n);
  }
  arity(n: string) {
    const op = native.get(n);
    return op === undefined ? this.src.ctors.get(n)?.args.length : op === 8 || op === 13 ? 1 : 2;
  }
  build(n: string, vs: number[]) {
    const op = native.get(n);
    if (op !== undefined) return this.emit(6, op, vs[0]!, vs[1] ?? 0);
    if (n === CHAR) vs[1] = SMALL; // erased scalar proof
    return this.emit(lazyLast.has(n) ? 11 : 4, this.ctors.get(n)!, ...vs);
  }
  call(fn: number, args: number[]) {
    if (args.length > 4096) throw Error("application arity");
    return args.length ? this.emit(3, fn, args.length, ...args) : fn;
  }
  lam(n: number, body: number) {
    if (n > 4096) throw Error("lambda arity");
    return n ? this.emit(1, n, body) : body;
  }

  // One descriptor per flattened tag. The branch runs with fields and
  // induction hypotheses interleaved in the order AnTT gives them.
  branch(c: Ctor, branch: Term, env: Env) {
    const slots: number[] = [];
    c.args.forEach((arg, i) => {
      if (i >= 256) throw Error("too many constructor fields " + c.n);
      slots.push(i);
      if (arg) {
        if (arg.pre > 4096) throw Error("functional hypothesis arity");
        slots.push(i + 256 * (arg.pre + 1));
      }
    });
    const params = branch.k === "lam" ? branch.ps : [];
    if (slots.length > 4096) throw Error("branch arity");
    const vars = binders(params);
    while (vars.length < slots.length) vars.push({ name: "", used: true });
    const value = this.expr(branch.k === "lam" ? branch.b : branch, env.concat(vars));
    const extra = Array.from({ length: Math.max(0, slots.length - params.length) }, (_, i) => LOCAL + slots.length - params.length - 1 - i);
    const body = this.lam(vars.length - slots.length, this.call(value, extra));
    return this.emit(body, slots.length, ...slots.map((s, i) => vars[i]!.used ? s : 0xffffffff));
  }
  elimination(name: string, args: Term[], env: Env) {
    const d = this.src.data.get(name);
    if (!d) throw Error("elim on " + name);
    const cs = d.ctors.flat(), start = d.params + d.group.length;
    if (args.length < start + cs.length) throw Error("missing branches for " + name);
    const end = start + cs.length + d.indices;
    const missing = Math.max(0, end + 1 - args.length);
    const scrut = args[end], scope = missing ? env.concat(binders(Array(missing).fill(""))) : env;
    const branches = cs.map((c, i) => this.branch(c, args[start + i]!, scope));
    const returnsLambda = branches.every(offset => {
      const body = this.code[-offset - 1]!;
      return body < 0 && this.code[-body - 1] === 1;
    });
    const kind = (name === NAT ? 1 : 0) | (returnsLambda ? 2 : 0);
    const ref = this.emit(9, scrut ? this.expr(scrut, env) : LOCAL, kind, ...branches);
    return scrut ? this.call(ref, args.slice(end + 1).map(a => this.expr(a, env))) : this.lam(missing, ref);
  }
  expr(t: Term, env: Env): number {
    switch (t.k) {
      case "type": return SMALL;
      case "nat": {
        if (+t.v < SMALL) return SMALL + Number(t.v);
        return this.constant("#nat:" + t.v, () => this.emit(7, t.v.length, ...Buffer.from(t.v)));
      }
      case "str": return this.string(t.v);
      case "var":
        for (let i = env.length - 1; i >= 0; i--) if (env[i]!.name === t.n) {
          env[i]!.used = true;
          return LOCAL + env.length - 1 - i;
        }
        throw Error("unbound " + t.n);
      case "glob": return this.global(t.n);
      case "rec": return this.record(t.fs, env);
      case "proj": return this.emit(5, intern(this.fields, t.f), this.expr(t.e, env));
      case "lam": return this.lam(t.ps.length, this.expr(t.b, env.concat(binders(t.ps))));
      case "let": return this.emit(2, this.expr(t.e, env), this.expr(t.b, env.concat(binders([t.n]))));
      case "elim": throw Error("bare elim on " + t.d);
      case "app": {
        const f = t.f;
        if (f.k === "elim") return this.elimination(f.d, t.as, env);
        if (f.k === "glob") {
          if (this.src.types.has(f.n)) return SMALL;
          if (this.arity(f.n) === t.as.length)
            return this.build(f.n, t.as.map((a, i) => f.n === CHAR && i === 1 ? SMALL : this.expr(a, env)));
        }
        return this.call(this.expr(f, env), t.as.map(a => this.expr(a, env)));
      }
    }
  }

  mark(n: string, ref: number) {
    const rule = marks.get(n);
    if (!rule || ref >= 0) return;
    const p = -ref - 1;
    // a changed definition may take other arguments. Without a hint it's slower, and the answer is the same
    if (this.code[p] !== 1 || this.code[p+1] !== rule.length || (rule === "nth" && this.src.defs.get(n)!.source !== NTH)) return;
    const mask = [...rule].reduce((m, k, i) => k === "T" ? m | (1 << i) : m, 0);
    const aux = rule === "nth" ? ["std.List.Defs.[]", "std.List.Defs.◌∷◌", "std.Option.none", "std.Option.some"]
      .map(c => { if (!this.ctors.has(c)) throw Error("missing " + c); return this.ctors.get(c)!; }) : [];
    this.code[p+2] = this.emit(10, this.code[p+2]!, rule.length, rule === "nth" ? 1 : 0,
      mask, 1 << [...marks.keys()].indexOf(n), ...aux);
  }

  write(root: string, out: string) {
    const ref = this.global(root), owners: [number, number][] = [];
    // Walking an insertion-ordered map includes newly discovered dependencies.
    for (const [n, id] of this.globals) {
      if (this.values[id] !== undefined) continue;
      const start = this.code.length;
      this.below = n.endsWith(".below") && this.src.data.has(n.slice(0, -6));
      try { this.values[id] = this.expr(this.src.term(n), []); }
      catch (err) { throw Error(n + ": " + err, {cause: err}); }
      this.mark(n, this.values[id]!);
      if (this.code.length !== start) owners.push([start, id]);
    }
    const cmp = ["lt", "eq", "gt"].map(n => this.ctors.get("Prim.Native.Nat." + n) ?? 0);
    const header = [706263, ref, this.globals.size, this.ctors.size, ...cmp, ...this.values, ...this.meta];
    if (header.length + this.code.length >= SMALL) throw Error("core too large");
    const words = new Uint32Array(header.length + this.code.length);
    for (const chunk of [header, this.code]) {
      let cursor = chunk === header ? 0 : header.length;
      for (const word of chunk) words[cursor++] = word < 0 ? header.length - word - 1 : word;
    }
    writeFileSync(out, words);
    // Map code ranges back to definitions for the profiler. A constant
    // introduced while packing a definition is charged to that definition.
    for (const range of owners) range[0] += header.length;
    writeFileSync(out + ".json", JSON.stringify({
      globals: [...this.globals.keys()], ctors: [...this.ctors.keys()], fields: [...this.fields.keys()], owners
    }));
  }
}

let last: { path: string; stamp: number; value: Declarations } | undefined;
export function pack(coreFile: string, wanted: string, outFile: string, sharedCore?: string) {
  let shared: Declarations | undefined;
  if (sharedCore) {
    const stamp = statSync(sharedCore).mtimeMs;
    if (last?.path !== sharedCore || last.stamp !== stamp)
      last = { path: sharedCore, stamp, value: new Declarations(sharedCore) };
    shared = last.value;
  }
  new Code(new Declarations(coreFile, shared)).write(wanted, outFile);
}

if (import.meta.main) {
  const [file, name, out, shared] = process.argv.slice(2);
  if (!file || !name || !out) throw Error("usage: bun pack.ts CORE_FILE QUALIFIED_NAME OUT [SHARED_CORE]");
  pack(file, name, out, shared);
}
