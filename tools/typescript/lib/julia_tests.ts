/**
 * Julia's own tests as small programs (#2551): each `@test ex` of a test file becomes a program that
 * runs the setup `ex` needs and prints `repr(ex)`; each `@test_throws T ex` one that runs the setup and
 * then `ex`, so that the program ends with `ex`'s error. A comparison (`a == b`, `a ≈ b`, `a < b <= c`,
 * `isequal(a, b)`, under a `!` or not) prints its verdict and then each term's `repr`, a line each
 * (#2557). None checks the test's own claim: what the program should print is what the reference Julia
 * prints when it runs it.
 *
 * The file's shape comes from `tools/julia/julia_tests_read.jl` (JuliaSyntax, in the reference Julia):
 * a tree of statements, each with its byte span, the names it defines and uses, and, for `@testset`s,
 * `for`, `while`, `let`, `if`, `begin` and `do` blocks that hold tests, the statements of the body. This
 * module picks the setup and writes the program; it reads no Julia itself.
 *
 * The setup of a test is picked frame by frame, from the body that holds the test out to the file:
 * - in each body, the statements before the test (and after it, in a loop's body, as the next turn sees
 *   them) that define a name the test needs (`@enum T a b` defines `T`, `a` and `b`), or change one in
 *   place (`push!(v, 1)`, the first argument of a `!` function, or of a call made for its effect,
 *   `write(io, x)`; a change through Base's or Core's properties, `pop!(Base.Experimental._hint_handlers[k])`,
 *   is to that path, which only a test that reads it needs, not to Base), or add a method that mentions one
 *   to a function the file doesn't define (`Base.isless(a::T, b::T) = …`), or that break or continue a
 *   loop; a picked statement's names are needed in turn, until nothing more is picked;
 * - each enclosing `for`, `while`, `let`, `if` and call with a `do` block (`setprecision(53) do`) is kept
 *   around the test with its header, as written, and an `elseif` or `else` branch as `if !(a) && (b)`:
 *   the conditions before it false, its own true;
 *   a `@testset … begin` becomes the `let` that Test makes of it, and a `@testset … for` its loop; a
 *   `begin` block adds nothing;
 * - a `using` or `import` is setup for the names it binds (`using Dates`, `import .Mod: x as y`), and
 *   reads the file's own module it names; a macro the file defines is setup for the statements that call
 *   it; a name interpolated into a quote (`:($M.@m)`) is a use; `(c::T)(x) = …` is a method on calls of a
 *   T, picked with T;
 * - the file's other whole-package `using` lines are kept when a name the program needs is defined by none
 *   of the file, Base or Core (by Test, or by a package); a line that binds names of its own (`import
 *   LibGit2`, `using Base: Bottom`) comes only as setup, above. Of a whole package's `using`, only those whose
 *   package exports such a name, or whose exports aren't known; and when the file `include`s a helper file
 *   before the test (`testhelpers/OffsetArrays.jl`), the program loads it from the exported tree if the
 *   helper defines such a name (`helperDefines`: its statements' names, its modules' exports) or the
 *   program reads the helper's module by name (`X = Main.X`), or what it defines isn't known; not
 *   otherwise (test/core.jl's `include("testenv.jl")`, #2924), and a name no helper defines either is the
 *   reader's (test/tuple.jl:903's `where N`). `using Test` is the program's first line only when the
 *   program uses Test (`usesTest`), whatever the file's lines say;
 * - a test whose expression changes a name in place (`@test pop!(s, 1) == 1`; `read`, `write` and `seek` of a
 *   stream change it too) is setup for a later test that reads the name, run for its change with its verdict
 *   dropped (a `@test_throws`'s inside `try`), and so is such a test before it in a helper function (#3135);
 *   a change to a method table or binding is setup for the names it changes: `Base.delete_method(which(f, …))`
 *   for `f`, `Base.delete_method(m)` for what the statement defining `m` reads, `Base.delete_binding(M, :x)`
 *   for `x`, `M.eval(ex)` for `M`; `close(io)` changes `io` as `write` does;
 * - `ex = @test_throws T f(x)` is a test, and setup for a later test that reads `ex`, as
 *   `ex = (; value = <the exception>)`: what of Test's result such a test reads (`ex.value.msg`); a name an
 *   `if` assigns in a branch, or `eval(Meta.parse("function f(x) … end"))` defines, is defined after it.
 * A `@__DIR__` in the program is the test file's directory in the exported tree. A name a loop or `let`
 * binds hides the same name outside it. Too much setup is harmless, as Julia's
 * run of the program is the expectation; too little makes Julia fail, and the program is dropped.
 */
import { posix } from "node:path";

/** A statement of a test file, as `julia_tests_read.jl` writes it. */
export interface Stmt {
  k: string;
  s: number;
  e: number;
  line: number;
  def?: string[];
  use?: string[];
  ext?: string[];
  /** Base's and Core's names it reads (`map`, `Base.BitInteger_types`): the ranking's stand-in asks which Verne lacks. */
  glob?: string[];
  testnames?: string[];
  mac?: string[];
  inf?: number[][];
  ctl?: boolean;
  mut?: string[];
  /** `Base.delete_method(m)`'s `m` (#3135): the statement changes the function whose method the statement that defines `m` finds. */
  del?: string[];
  he?: number;
  body?: Stmt[];
  loop?: Stmt;
  buried?: { k: string; line: number; why: string }[];
  /** A helper function's tests in full, in `buried`'s order: each a program made from a call of the function. */
  tests?: Stmt[];
  mods?: string[];
  /** A module's exports, from its `export` lines (`OffsetArray` for test/testhelpers/OffsetArrays.jl's module). */
  exp?: string[];
  x?: number[];
  kw?: number[][];
  kwnames?: string[];
  call?: { f: number[]; args: number[][] };
  /** A definition that adds a method to a function the file doesn't define (`Base.isless(a::T, b::T) = …`). */
  extends?: boolean;
  cmp?: Comparison;
  /**
   * The name a `@test_throws` binds, `ex = @test_throws T f(x)`, for later tests that read its result
   * (`ex.value.msg`): as their setup it is `ex = (; value = <the exception>)`, which is what of Test's
   * `Pass` they read.
   */
  bind?: string;
  /** An `if`'s `elseif` and `else` branches that hold tests, each an `if` of its own with `cond`. */
  alt?: Stmt[];
  /** A branch's conditions: each one's span, and whether it is negated (1): `if !(a) && (b)`. */
  cond?: number[][];
}

/**
 * A comparison test's parts (#2557), as Test's `get_test_result` reads them: the terms' spans, the
 * operators between them (one for a call), whether they are written between the terms (`a == b`, `a < b
 * <= c`, `A <: B`) or called (`isequal(a, b)`), and whether a `!` wraps the whole.
 */
export interface Comparison {
  neg: boolean;
  ops: string[];
  terms: number[][];
  infix: boolean;
}

/** A test file's shape: its path under the Julia tree, and its top-level statements (or why none). */
export interface FileShape {
  path: string;
  body?: Stmt[];
  error?: string;
}

/**
 * What a test needs, most demanding first (the survey's columns): a package's names (`using` kept), a
 * helper file the test file `include`s (loaded from the tree), Test's own, a macro besides Test's, helper
 * definitions (functions, types, constants), setup statements, only the `for`, `while`, `let`, `if` or
 * `do` around it, or nothing but Base: literals and Base's functions.
 */
export const NEEDS = ["package", "included", "Test", "macros", "helpers", "setup", "wrapped", "literal"] as const;
export type Need = (typeof NEEDS)[number];

/** Why a test isn't made into a program. */
export const SKIPS = [
  "broken",
  "skip",
  "other_test",
  "function",
  "try",
  "else",
  "macro",
  "testset_form",
  "do",
  "other",
  "keywords",
  "include",
  "unresolved",
] as const;

/** One test of a file: its program, or why there is none. */
export interface Extracted {
  /** `PATH:LINE`, and `#N` after it for the N-th test (from 2) that starts on the line. */
  id: string;
  path: string;
  line: number;
  /** `test` or `throws`, or the skipped macro's kind. */
  kind: string;
  need?: Need;
  skip?: string;
  program?: string;
  /** Base's and Core's names the program reads, sorted: in the test, its setup, and the headers around it. */
  globals?: string[];
  /**
   * The program's lines (1-based, first and last) that hold the test's own expression: where an error a
   * `@test_throws` program expects must come from, not from its setup.
   */
  test?: [number, number];
}

const TEST_KINDS = new Set(["test", "throws", "broken", "skip", "other_test"]);
const CONTAINERS = new Set(["testset", "for", "while", "let", "if", "do", "block", "module"]);

/** A body with the test's place in it, and what encloses the body. */
interface Frame {
  body: Stmt[];
  index: number;
  /** The statement whose body this is: null for the file's top level. */
  owner: Stmt | null;
  /** How the program writes `owner` around what is inside: `wrap` keeps its header, `let` is a testset's. */
  how: "top" | "wrap" | "let" | "flat";
}

/** The text of `src`'s bytes `[s, e)`. */
const slice = (src: Buffer, s: number, e: number) => src.subarray(s, e).toString("utf8");

/** `text` (bytes `[s, e)` of `src`) with each span `[rs, re)` of `reps` replaced by its text; a span inside one before it is left out. */
function replaced(src: Buffer, s: number, e: number, reps: [number, number, string][]): string {
  let out = "";
  let at = s;
  for (const [rs, re, text] of [...reps].sort((a, b) => a[0] - b[0])) {
    if (rs < at || re > e) continue;
    out += slice(src, at, rs) + text;
    at = re;
  }
  return out + slice(src, at, e);
}

/** The `@inferred X` calls `inf` as replacements by `(X)`. */
const inferredReps = (src: Buffer, inf: number[][] = []): [number, number, string][] =>
  inf.map(([is = 0, ie = 0, xs = 0, xe = 0]) => [is, ie, "(" + slice(src, xs, xe) + ")"]);

/** `text` (bytes `[s, e)` of `src`) with each `@inferred X` inside it replaced by `(X)`. */
const stripInferred = (src: Buffer, s: number, e: number, inf: number[][] = []): string => replaced(src, s, e, inferredReps(src, inf));

const statementText = (src: Buffer, st: Stmt) => stripInferred(src, st.s, st.e, st.inf);

/**
 * Whether a statement may be setup: not a test, not a block that holds tests, and no tests buried in it but
 * a helper function's. A `using` or `import` is, for the names it binds (`using Dates`, `import .Mod: x as y`).
 */
const isSetup = (st: Stmt) =>
  (!TEST_KINDS.has(st.k) || st.bind !== undefined) &&
  !CONTAINERS.has(st.k) &&
  st.k !== "include" &&
  (st.buried === undefined || st.tests !== undefined);

/**
 * A test whose expression changes a name in place (`mut`: `@test pop!(s, 1) == 1`, `@test read(f, UInt8) ==
 * 0x55`) is setup for a later test that reads the name (#3135): run for that change, its verdict dropped.
 * Without it `@test_throws KeyError pop!(s, 1)` finds the key still there, and Julia throws nothing.
 */
const isEffectTest = (st: Stmt) => (st.k === "test" || st.k === "throws") && st.bind === undefined && (st.mut?.length ?? 0) > 0 && st.x !== undefined;

/** An effect test's expression as a statement: a `@test_throws`'s, or one with keywords (`broken=true`), inside `try`. */
function effectText(src: Buffer, st: Stmt): string {
  const ex = stripInferred(src, st.x?.[0] ?? 0, st.x?.[1] ?? 0, st.inf).trim();
  return st.k === "test" && (st.kw?.length ?? 0) === 0 ? ex : `try; ${ex}; catch; end`;
}

/** `ex = @test_throws T f(x)` as setup: `ex` bound to what later tests read of Test's result, its `value`, the exception. */
const bindText = (src: Buffer, st: Stmt) =>
  `${st.bind} = (; value = (try; ${stripInferred(src, st.x?.[0] ?? 0, st.x?.[1] ?? 0, st.inf).trim()}; catch err; err; end))`;

/**
 * A helper function's text (#2551) with each of its tests `nothing`, but `t`, which is `lines`, indented
 * after the first as `t` is; and `@inferred` dropped outside the tests.
 */
function helperText(src: Buffer, def: Stmt, t?: Stmt, last?: string): string {
  const tests = def.tests ?? [];
  const inside = (is: number, ie: number) => tests.some((o) => o.s <= is && ie <= o.e);
  let lines = "nothing";
  if (t !== undefined && last !== undefined) {
    const lineStart = src.lastIndexOf(10, t.s - 1) + 1;
    const indent = /^[ \t]*/.exec(slice(src, lineStart, t.s))?.[0] ?? "";
    lines = last.replace(/\n/g, "\n" + indent);
  }
  // A test before `t` that changes a name in place runs for its change (#3135): `t` may read it.
  const other = (o: Stmt) => (t !== undefined && o.s < t.s && isEffectTest(o) ? effectText(src, o) : "nothing");
  const reps: [number, number, string][] = [
    ...tests.map((o): [number, number, string] => [o.s, o.e, o === t ? lines : other(o)]),
    ...inferredReps(src, def.inf).filter(([is, ie]) => !inside(is, ie)),
  ];
  return replaced(src, def.s, def.e, reps);
}

const intersects = (a: string[] | undefined, b: Set<string>) => (a ?? []).some((x) => b.has(x));

/**
 * The statements of `frame`'s body that the names in `needed` pick, in source order; `needed` grows.
 * Those `texts` rewrites are candidates too.
 */
function pickInFrame(frame: Frame, needed: Set<string>, texts: Map<Stmt, string>): Stmt[] {
  const loop = frame.owner !== null && (frame.owner.k === "for" || frame.owner.k === "while");
  const candidates = frame.body.filter((st, i) => (isSetup(st) || texts.has(st) || isEffectTest(st)) && (i < frame.index || (loop && i > frame.index)));
  // A statement after the test reaches it on the loop's next turn, by the names the loop doesn't bind
  // anew: `f(T, shape)` after the test changes no `T` of `for T in …` that the next turn sees.
  const fresh = new Set(loop ? (frame.owner?.def ?? []) : []);
  const after = (st: Stmt) => frame.body.indexOf(st) > frame.index;
  const reaches = (names: string[] | undefined, st: Stmt) => (names ?? []).some((n) => needed.has(n) && !(after(st) && fresh.has(n)));
  // `Base.delete_method(m)` reaches the test through the last statement before it that defines `m`
  // (`m = which(f, ())`), by what that statement reads (#3135). It is picked with that statement alone:
  // `m` itself isn't needed, or every other `m = …` of the body (each before its own deletion) would be.
  const definer = (st: Stmt, m: string) => frame.body.slice(0, frame.body.indexOf(st)).reverse().find((o) => (o.def ?? []).includes(m));
  const deletes = (st: Stmt) => (st.del ?? []).some((m) => reaches(definer(st, m)?.use, st));
  const picked = new Set<Stmt>();
  const pick = (st: Stmt) => {
    picked.add(st);
    for (const n of st.use ?? []) if (!(st.del ?? []).includes(n)) needed.add(n);
    for (const m of st.del ?? []) {
      const o = definer(st, m);
      if (o !== undefined && !picked.has(o)) pick(o);
    }
  };
  for (let grew = true; grew; ) {
    grew = false;
    for (const st of candidates) {
      if (picked.has(st)) continue;
      const wanted =
        reaches(st.def, st) ||
        ((st.k === "other" || isEffectTest(st)) && reaches(st.mut, st)) ||
        deletes(st) ||
        (st.extends === true && intersects(st.use, needed)) ||
        (loop && st.ctl === true);
      if (!wanted) continue;
      pick(st);
      grew = true;
    }
  }
  return frame.body.filter((st) => picked.has(st));
}

/** The statements inside `st` at any depth: its body's, its branches' and its loop's, and theirs. */
const inside = (st: Stmt): Stmt[] => [...(st.body ?? []), ...(st.alt ?? []), ...(st.loop !== undefined ? [st.loop] : [])].flatMap((c) => [c, ...inside(c)]);

/**
 * A module of the file that holds tests (`module TestMod7648 … @test … end`, test/reflection.jl), made a
 * candidate for setup as a helper function is: it defines its name, reads what its statements read but
 * define themselves (and Test, for its `using ..Test`), and is written with each test inside it `nothing`. A later test that reads the module
 * (`Base.binding_module(TestMod7648, :d7648)`) gets it as setup; a test inside it doesn't, as its frame.
 */
function moduleSetup(src: Buffer, top: Stmt[]): Map<Stmt, string> {
  const texts = new Map<Stmt, string>();
  for (const st of top.flatMap((t) => [t, ...inside(t)])) {
    if (st.k !== "module") continue;
    const name = /^\s*(?:bare)?module\s+(\w+)/.exec(slice(src, st.s, st.e))?.[1];
    if (name === undefined) continue;
    const within = inside(st);
    const defs = new Set([name, ...within.flatMap((x) => x.def ?? [])]);
    st.def = [name];
    st.use = [...new Set(within.flatMap((x) => x.use ?? []))].filter((n) => !defs.has(n)).sort();
    const tests = within.filter((x) => TEST_KINDS.has(x.k));
    // What its other statements read from outside the file, and Test when it reads Main's (`using ..Test`).
    const rest = within.filter((x) => !TEST_KINDS.has(x.k));
    const readsTest = /^\s*(?:using|import)\s+\.\.Test\b/m.test(slice(src, st.s, st.e));
    st.ext = [...new Set([...rest.flatMap((x) => x.ext ?? []), ...(readsTest ? ["Test"] : [])])].sort();
    st.testnames = [...new Set([...rest.flatMap((x) => x.testnames ?? []), ...(readsTest ? ["Test"] : [])])].sort();
    texts.set(st, replaced(src, st.s, st.e, tests.map((t): [number, number, string] => [t.s, t.e, "nothing"])));
  }
  return texts;
}

/** An `elseif` or `else` branch's header: `if !(a) && (b)`, its conditions as written, `@inferred` dropped. */
const branchHeader = (src: Buffer, b: Stmt) =>
  "if " + (b.cond ?? []).map(([s = 0, e = 0, neg = 0]) => `${neg === 1 ? "!" : ""}(${stripInferred(src, s, e, b.inf).trim()})`).join(" && ");

/**
 * The program's lines for a test, inside out: each frame's setup, and the frames' headers around them. A
 * statement in `texts` is written as its text there (a helper function with its test made the program's).
 */
function assemble(src: Buffer, frames: Frame[], last: string, needed: Set<string>, texts = new Map<Stmt, string>()): { text: string; setup: Stmt[] } {
  const statementText = (src: Buffer, st: Stmt) =>
    texts.get(st) ??
    (st.bind !== undefined ? bindText(src, st) : st.tests !== undefined ? helperText(src, st) : isEffectTest(st) ? effectText(src, st) : stripInferred(src, st.s, st.e, st.inf));
  // Inside out: the innermost frame first.
  let inner: string[] = [last];
  const setup: Stmt[] = [];
  for (let f = frames.length - 1; f >= 0; f--) {
    const frame = frames[f] as Frame;
    const picked = pickInFrame(frame, needed, texts);
    setup.push(...picked);
    const before = picked.filter((st) => frame.body.indexOf(st) < frame.index).map((st) => statementText(src, st));
    const after = picked.filter((st) => frame.body.indexOf(st) > frame.index).map((st) => statementText(src, st));
    let lines = [...before, ...inner, ...after];
    const owner = frame.owner;
    if (owner !== null && frame.how !== "flat") {
      for (const n of owner.def ?? []) needed.delete(n);
      for (const n of owner.use ?? []) needed.add(n);
      const indent = (xs: string[]) => xs.map((x) => "    " + x.replace(/\n/g, "\n    "));
      const header = frame.how === "let" ? "let" : owner.cond !== undefined ? branchHeader(src, owner) : stripInferred(src, owner.s, owner.he ?? owner.s, owner.inf).trimEnd();
      lines = [header, ...indent(lines), "end"];
    }
    inner = lines;
  }
  return { text: inner.join("\n"), setup };
}

/** The statements before the test in each of its frames, outermost first. */
const before = (frames: Frame[]) => frames.flatMap((f) => f.body.slice(0, f.index));

/**
 * An `include` of a helper file by a path known from the text, as test files load them:
 * `include("testhelpers/X.jl")`, also under `isdefined(Main, :X) || @eval Main`, or
 * `include(joinpath(@__DIR__, "../Compiler/test/irutils.jl"))`, whose parts are joined.
 */
const INCLUDE =
  /^\s*(?:isdefined\(Main,\s*:\w+\)\s*\|\|\s*)?(?:@eval\s+Main\s+)?include\((?:"([^"$\\]+)"|joinpath\(\s*@__DIR__\s*((?:,\s*"[^"$\\]+"\s*)+)\))\)\s*$/;

/** A statement's text without an `if !isdefined(@__MODULE__, :X) … end` around it, as test/abstractarray.jl guards an include. */
const unguarded = (text: string) => /^\s*if\s+!isdefined\((?:@__MODULE__|Main),\s*:\w+\)\s*\n([^\n]*)\n\s*end\s*$/.exec(text)?.[1] ?? text;

/** The path an `INCLUDE` match names, from the test file's directory. */
const includePath = (m: RegExpExecArray) => m[1] ?? [...(m[2] ?? "").matchAll(/"([^"]+)"/g)].map((p) => p[1]).join("/");

/**
 * A helper file loaded before the test: its path in the tree (`Compiler/test/irutils.jl`, `..` resolved),
 * the module its name gives (`OffsetArrays` for `testhelpers/OffsetArrays.jl`), and the program's line
 * that loads it from the exported tree, when the tree is known.
 */
interface Load {
  file: string;
  module: string;
  line?: string;
}

/**
 * The helper files loaded before the test, in any of its frames: `tree` is the tree's path from the
 * program's directory, and the path is the test file's directory's (`include` reads a path from the
 * file's own directory).
 */
const loadsBefore = (src: Buffer, frames: Frame[], path: string, tree?: string): Load[] =>
  includeMatches(src, frames).map((m) => {
    const dir = path.split("/").slice(0, -1).join("/");
    const rel = includePath(m);
    return {
      file: posix.normalize(`${dir}/${rel}`),
      module: (rel.split("/").pop() ?? "").replace(/\.jl$/, ""),
      ...(tree === undefined ? {} : { line: `include(${JSON.stringify(`${tree}/${dir}/${rel}`)})` }),
    };
  });

/**
 * Whether a helper file's text uses Test without loading it itself (test/generic_map_tests.jl calls
 * `@test` and relies on the test file's `using Test`; testhelpers/StridedArrays.jl has its own `using Test:
 * @test_throws`): a program that loads such a file starts with `using Test`.
 */
export const helperNeedsTest = (text: string): boolean => TEST_USE.test(text) && !/^\s*(?:using|import)\s+Test\b/m.test(text);

/**
 * What the extractor knows of the helper files a test file `include`s, each by its path in the tree
 * (`test/testenv.jl`): whether it uses Test without loading it (`helperNeedsTest`), and the names it
 * defines (`helperDefines`), or undefined when they aren't known, so that the program loads it.
 */
export interface Helpers {
  needsTest: (file: string) => boolean;
  defines: (file: string) => Set<string> | undefined;
}

/**
 * Without the tree's files at hand, whether a helper file needs Test is guessed from its path: the files
 * of `testhelpers/` don't (the only one that uses Test loads it), any other may; and what one defines is
 * unknown, so every helper file before the test is loaded.
 */
const GUESSED: Helpers = { needsTest: (file) => !file.includes("testhelpers/"), defines: () => undefined };

/**
 * The names a helper file defines, from its shape: what each statement defines, at any depth (testenv.jl
 * defines everything inside `if !@isdefined(testenv_defined) … end`), and each module's exports. A
 * program needs the file only when it reads one of them.
 */
export function helperDefines(shape: FileShape): Set<string> {
  const out = new Set<string>();
  const visit = (st: Stmt): void => {
    for (const n of [...(st.def ?? []), ...(st.exp ?? [])]) out.add(n);
    for (const x of [...(st.body ?? []), ...(st.alt ?? []), ...(st.loop === undefined ? [] : [st.loop])]) visit(x);
  };
  for (const st of shape.body ?? []) visit(st);
  return out;
}

/** Every helper file a test file `include`s by a literal path, anywhere in it, as paths of the tree. */
export function helperFiles(shape: FileShape, src: Buffer): string[] {
  const out = new Set<string>();
  const visit = (st: Stmt): void => {
    if (!CONTAINERS.has(st.k)) {
      const m = INCLUDE.exec(unguarded(statementText(src, st)));
      if (m !== null) out.add(posix.normalize(`${shape.path.split("/").slice(0, -1).join("/")}/${includePath(m)}`));
    }
    for (const x of [...(st.body ?? []), ...(st.alt ?? []), ...(st.loop === undefined ? [] : [st.loop])]) visit(x);
  };
  for (const st of shape.body ?? []) visit(st);
  return [...out].sort();
}

/** The literal includes before the test, in any of its frames. */
const includeMatches = (src: Buffer, frames: Frame[]) =>
  before(frames)
    .map((st) => INCLUDE.exec(unguarded(statementText(src, st))))
    .filter((m): m is RegExpExecArray => m !== null);

/** Each package a `using` of the corpus names (`Random`, `Base.MathConstants`), and the names it exports. */
export type Exports = Map<string, Set<string>>;

/** A whole package's `using`, which binds its exports: `using Dates`, not `using Dates: Second` or `import Dates`. */
const WHOLE_USING = /^\s*using\s+[^:]*$/;

/**
 * Of a whole package's `using` (`using Random`, `using Random, LinearAlgebra`), the packages to keep: those
 * that export a name of `wanted`, and those whose exports aren't known (`exports` lacks them: they didn't
 * load, or are a helper file's `.Main.X`); never Test, which the program's first line brings when the
 * program uses it (`usesTest`). Null for every other form, which is kept as written: `using M: x`
 * and `import M` bind only names the file defines, which are picked as setup.
 */
export const keptPackages = (text: string, mods: string[], wanted: Set<string>, exports: Exports): string[] | null => {
  if (!WHOLE_USING.test(text) || mods.length === 0) return null;
  return mods.filter((m) => {
    if (m === "Test") return false;
    const names = exports.get(m);
    return names === undefined || [...wanted].some((n) => names.has(n));
  });
};

/**
 * A call of one of Test's macros (`@test`, `@test_throws`, `@testset`, `@inferred`: what a setup's own
 * macro writes, `@testintersect`'s `@test`), or Test named (`Test.GenericString`, a module's `using ..Test`).
 */
const TEST_USE = /(?<![\w.])@(?:test(?:_\w+|set)?|inferred)\b|(?:^|[^\w.]|\.\.)Test\b/m;

/**
 * Whether a program uses Test (#2551): it reads one of Test's exports (`testNames`, the reader's: the
 * macros aren't among them, a test being a statement of its own), or its text (`body`: the setup, the
 * frames and the last lines) calls one of Test's macros or names Test (`TEST_USE`). Only then does it
 * start with `using Test`: the file's own `using Test` line says nothing of one program, and Verne runs
 * no stdlib package yet (#120), so a program that kept it for nothing was refused at its first line.
 * A program that loads a helper file using Test without loading it (test/generic_map_tests.jl) starts
 * with it too (`helperNeedsTest`).
 */
export const usesTest = (testNames: Set<string>, body: string): boolean => testNames.size > 0 || TEST_USE.test(body);

/**
 * The `using`/`import` lines before the test, in any of its frames, but those picked as setup and those
 * of the file's own modules (`import .Mod: x`), which only setup can bring in. Given `exports`, a whole
 * package's `using` keeps only the packages that export a name `wanted` the program reads from outside the
 * file (`using Random, LinearAlgebra` is `using Random` for a program that reads only `randstring`), and
 * is left out when none does. A relative one of a module
 * that an included helper file defines (`using .ULPError` after `include("testhelpers/ULPError.jl")`) is
 * kept: the program loads that file, and the module's exports are names no statement of the file defines.
 * A module's `using ..Test` (test/syntax.jl's `module ImplicitCurlies`) is `using Test` in the program,
 * which runs in `Main`, where `..Test` is bound only once `using Test` has run. One of a helper's module
 * the program doesn't load (`using .Main.OffsetArrays`, test/enums.jl's `using Main.MacroCalls`, `dropped`)
 * is left out. Unless `named`, so is a line that binds names of its own (`import LibGit2`, `import
 * Base.*`, `using Base: Bottom`): it is setup for them, picked when the program reads one, so one not
 * picked binds nothing the program reads (test/show.jl's tests ran `import LibGit2`, #2924).
 */
const usings = (
  src: Buffer,
  frames: Frame[],
  setup: Stmt[],
  helpers: Set<string>,
  wanted: Set<string>,
  { exports, dropped = new Set<string>(), named = true }: { exports?: Exports; dropped?: Set<string>; named?: boolean } = {},
) =>
  before(frames).flatMap((st) => {
    if (st.k !== "using" || setup.includes(st)) return [];
    const text = slice(src, st.s, st.e);
    if (!named && !WHOLE_USING.test(text)) return [];
    const relative = /^\s*(?:using|import)\s+\.(?!Main\b)(\w+)/.exec(text);
    if (relative !== null && !helpers.has(relative[1] ?? "")) return [];
    const viaMain = /^\s*(?:using|import)\s+\.?Main\.(\w+)/.exec(text);
    if (viaMain !== null && dropped.has(viaMain[1] ?? "")) return [];
    const mods = st.mods ?? [];
    const kept = exports === undefined ? null : keptPackages(text, mods, wanted, exports);
    if (kept !== null && kept.length < mods.length) return kept.length === 0 ? [] : [`using ${kept.join(", ")}`];
    return [statementText(src, st).replace(/^(\s*)using\s+\.\.Test\s*$/, "$1using Test")];
  });

/** The text of `@test ex kw=v…`'s call, with the keywords Test adds to it: `f(a, b; kw=v)`. */
function withKeywords(src: Buffer, t: Stmt): string | null {
  const c = t.call;
  if (c === undefined || (t.kw ?? []).length === 0) return null;
  const f = slice(src, c.f[0] ?? 0, c.f[1] ?? 0);
  const args = c.args.map(([s = 0, e = 0]) => stripInferred(src, s, e, t.inf).trim());
  const kws = (t.kw ?? []).map(([s = 0, e = 0]) => slice(src, s, e).trim());
  return `(${f})(${args.join(", ")}; ${kws.join(", ")})`;
}

/** The names a comparison's program binds its terms to; a test whose text holds one isn't split into terms. */
const OPERAND = "operand_";

/**
 * The functions a program prints with: Base's own where a frame around the test binds `repr` or `println`
 * and so hides Base's (`let repr = sprint(show, …)`, test/show.jl).
 */
export const printers = (bound: Set<string> = new Set()) => ({
  repr: bound.has("repr") ? "Base.repr" : "repr",
  println: bound.has("println") ? "Base.println" : "println",
});

/**
 * A comparison test's last lines (#2557, the maintainer's decision: "verdict and operands"): each term
 * evaluated once, in order, as Test does, then the verdict and each term's `repr`, a line each, so that
 * a Verne that computes both sides wrong the same way still differs from Julia. `null` for a test that
 * isn't a comparison, or whose text already uses the names the program would bind.
 */
export function comparisonLines(src: Buffer, t: Stmt, p = printers()): string | null {
  const c = t.cmp;
  if (c === undefined || c.ops.length !== c.terms.length - 1 || c.ops.length === 0) return null;
  const terms = c.terms.map(([s = 0, e = 0]) => stripInferred(src, s, e, t.inf).trim());
  const kws = (t.kw ?? []).map(([s = 0, e = 0]) => slice(src, s, e).trim());
  if ([...terms, ...kws].some((x) => x.includes(OPERAND))) return null;
  const names = terms.map((_, i) => `${OPERAND}${i + 1}`);
  let verdict: string;
  if (kws.length > 0) {
    if (names.length !== 2) return null;
    verdict = `(${c.ops[0]})(${names.join(", ")}; ${kws.join(", ")})`;
  } else if (c.infix) {
    verdict = names.map((n, i) => (i === 0 ? n : `${c.ops[i - 1]} ${n}`)).join(" ");
  } else {
    verdict = `${c.ops[0]}(${names.join(", ")})`;
  }
  if (c.neg) verdict = `!(${verdict})`;
  const lets = names.map((n, i) => `${n} = (${terms[i]})`).join(", ");
  return [`let ${lets}`, `    ${p.println}(${p.repr}(${verdict}))`, ...names.map((n) => `    ${p.println}(${p.repr}(${n}))`), "end"].join("\n");
}

/**
 * Where the test's own lines `own` sit in `program`: the last place its first line is written (inside a
 * helper function's text for a test made from the function's call), and as many lines on.
 */
export function testLines(program: string, own: string): { test?: [number, number] } {
  const lines = program.split("\n");
  const first = own.split("\n")[0]?.trim() ?? "";
  for (let i = lines.length - 1; i >= 0; i--) if (first !== "" && lines[i]?.trim() === first) return { test: [i + 1, i + own.split("\n").length] };
  return {};
}

/**
 * `text` with each `@__DIR__` the test file's directory in the exported tree, as the program's own
 * directory sees it: `module IRUtils include(joinpath(@__DIR__, "../Compiler/test/irutils.jl")) end`
 * loads from the tree, not from beside the program. `tree` is the tree's path from the program's
 * directory, `path` the test file's.
 */
export const atTestDir = (text: string, tree: string, path: string): string =>
  text.replaceAll("@__DIR__", `joinpath(@__DIR__, ${JSON.stringify(`${tree}/${path.split("/").slice(0, -1).join("/")}`)})`);

/** The header comment every program starts with. */
export function header(id: string, kind: string, source: string): string {
  return `# ${kind === "throws" ? "@test_throws" : "@test"} at ${id} of ${source}, extracted by tools/typescript/src/julia_tests.ts (#2551)`;
}

/**
 * Every test of a file: a program for each one that can have one, and why not for the others. `tree`,
 * the Julia tree's path from the directory the programs are written to, lets a test whose names come
 * from a helper file the test file `include`s load it from there; without it such a test is skipped.
 * `exports`, the names each package exports, keeps only the `using` lines of packages that export a name
 * the program reads; without it, every `using` of the file before the test is kept.
 */
export function extract(
  shape: FileShape,
  src: Buffer,
  source: string,
  tree?: string,
  exports?: Exports,
  helpers: Helpers = GUESSED,
): Extracted[] {
  const out: Extracted[] = [];
  const perLine = new Map<number, number>();
  const idOf = (line: number) => {
    const n = (perLine.get(line) ?? 0) + 1;
    perLine.set(line, n);
    return `${shape.path}:${line}${n > 1 ? `#${n}` : ""}`;
  };
  const top = shape.body ?? [];
  const modules = moduleSetup(src, top);
  // A file that loads helpers (`include("testhelpers/…")`, also inside `@eval`) before the test, in one
  // of the test's frames. An include inside an earlier block (a `@testset` that loads a helper for its
  // own tests) doesn't count: the test's names then come from elsewhere, a package's `using`.
  const hasInclude = (frames: Frame[]) =>
    before(frames).some((st) => st.k === "include" || (!CONTAINERS.has(st.k) && slice(src, st.s, st.e).includes("include(")));

  const howOf = (st: Stmt): Frame["how"] => (st.k === "testset" ? "let" : st.k === "block" || st.k === "module" ? "flat" : "wrap");

  // `body` is `owner`'s (null: the file's), written around what it holds as `how` says; `outer` are the
  // frames that hold `owner`.
  // The statements that are neither tests nor blocks, with their frames, in file order: where a helper
  // function's call is looked for.
  const leaves: { st: Stmt; frames: Frame[] }[] = [];
  // A helper function's tests, each with its id, made into programs once every call is known.
  const helped: { id: string; t: Stmt; def: Stmt }[] = [];
  const visit = (body: Stmt[], owner: Stmt | null, how: Frame["how"], outer: Frame[]) => {
    body.forEach((st, index) => {
      const frames: Frame[] = [...outer, { body, index, owner, how }];
      if (st.tests !== undefined && st.tests.length === (st.buried ?? []).length) {
        for (const t of st.tests) helped.push({ id: idOf(t.line), t, def: st });
      } else {
        for (const b of st.buried ?? []) out.push({ id: idOf(b.line), path: shape.path, line: b.line, kind: b.k, skip: b.why });
      }
      if (st.k === "testset" && st.loop !== undefined) return visit([st.loop], st, "flat", frames);
      for (const alt of st.alt ?? []) visit(alt.body ?? [], alt, "wrap", frames);
      if (CONTAINERS.has(st.k) && st.body !== undefined) return visit(st.body, st, howOf(st), frames);
      if (!TEST_KINDS.has(st.k)) {
        if (!CONTAINERS.has(st.k)) leaves.push({ st, frames });
        return;
      }
      const base = { id: idOf(st.line), path: shape.path, line: st.line, kind: st.k };
      const last = lastLines(st, bindings(frames));
      out.push(typeof last === "string" ? program(base, st, frames, last, new Set(st.use ?? []), []) : { ...base, ...last });
    });
  };

  /**
   * A test inside a helper function (#2551): the program is the first statement after the function that
   * calls it, with its setup, the function among it; in the function's text this test is the program's
   * last lines, and each other test `nothing`. A function no statement calls keeps its tests skipped as
   * `function`, as does one that holds a `@testset` (the reader gives no `tests` for it). A loop that
   * calls such functions is a container (`for T in …, shape in …` calling `test_indexing(T, shape)`), so
   * the call is a statement of its own inside the loop, and the other helpers' calls aren't its setup.
   */
  const fromCall = ({ id, t, def }: { id: string; t: Stmt; def: Stmt }): Extracted => {
    const base = { id, path: shape.path, line: t.line, kind: t.k };
    const names = new Set(def.def ?? []);
    const site = leaves.find(({ st }) => st.s >= def.e && st.k !== "def" && intersects(st.use, names));
    if (site === undefined) return { ...base, skip: "function" };
    const last = lastLines(t, bindings(site.frames));
    if (typeof last !== "string") return { ...base, ...last };
    const texts = new Map([[def, helperText(src, def, t, last)]]);
    // What the test itself needs too, as the function's text holds it: a macro only the tests call.
    const needed = new Set([...(site.st.use ?? []), ...(t.use ?? [])]);
    const done = program(base, t, site.frames, stripInferred(src, site.st.s, site.st.e, site.st.inf), needed, [site.st], texts, last);
    return done.program !== undefined && !done.setup.includes(def) ? { ...base, skip: "function" } : done;
  };

  /** The names the frames around a test bind (`let repr = …`): what may hide `repr` or `println`. */
  const bindings = (frames: Frame[]) => new Set(frames.flatMap((f) => f.owner?.def ?? []));

  /**
   * A test's last lines: its value printed, a comparison's verdict and terms, or a `@test_throws`'s
   * expression; or why there are none. `bound` are the names that may hide the printers (`printers`).
   */
  const lastLines = (st: Stmt, bound: Set<string>): string | { skip: string } => {
    const p = printers(bound);
    if (st.k !== "test" && st.k !== "throws") return { skip: st.k };
    const kwnames = st.kwnames ?? [];
    if (kwnames.includes("broken")) return { skip: "broken" };
    if (kwnames.includes("skip")) return { skip: "skip" };
    const compared = st.k === "test" ? comparisonLines(src, st, p) : null;
    let ex: string | null;
    if (compared !== null) {
      ex = compared;
    } else if (kwnames.length > 0) {
      ex = st.k === "test" ? withKeywords(src, st) : null;
      if (ex === null) return { skip: "keywords" };
    } else {
      ex = stripInferred(src, st.x?.[0] ?? 0, st.x?.[1] ?? 0, st.inf).trim();
    }
    return compared ?? (st.k === "test" ? `${p.println}(${p.repr}(${ex}))` : ex);
  };

  /**
   * The program that ends with `last` in `frames`, its setup picked for `needed`: the test `st`'s, or a
   * call of the helper function that holds it, with `also` (the call) and `texts` (the function's text).
   */
  const program = (
    base: Omit<Extracted, "need" | "skip" | "program" | "globals">,
    st: Stmt,
    frames: Frame[],
    last: string,
    needed: Set<string>,
    also: Stmt[],
    texts?: Map<Stmt, string>,
    own = last,
  ): Extracted & { setup: Stmt[] } => {
    const { text, setup } = assemble(src, frames, last, needed, new Map([...modules, ...(texts ?? [])]));
    // What the program holds: the test, its setup, and the headers of the frames around it.
    const held = [st, ...also, ...setup, ...frames.flatMap((f) => (f.owner !== null && f.how === "wrap" ? [f.owner] : []))];
    const ext = new Set(held.flatMap((x) => x.ext ?? []));
    const testNames = new Set(held.flatMap((x) => x.testnames ?? []));
    const macros = held.flatMap((x) => x.mac ?? []);
    const loaded = loadsBefore(src, frames, shape.path, tree);
    // A name of the module a helper file defines, read as the file's own (`X = Main.X` after its include).
    const helperModules = new Set(loaded.map((l) => l.module));
    // Or what a helper file defines in `Main` itself, read through `using .Main: TSlow` (test/reinterpretarray.jl).
    const fromMain = setup.filter((x) => x.k === "using" && /^\s*(?:using|import)\s+\.Main\s*:/.test(slice(src, x.s, x.e)));
    const readsHelper = held.some((x) => intersects(x.use, helperModules)) || fromMain.length > 0;
    // The need of a program that loads nothing from outside: by its macros, its setup and its frames.
    const plain = (): Need =>
      macros.length > 0
        ? "macros"
        : setup.some((x) => x.k === "def")
          ? "helpers"
          : setup.length > 0
            ? "setup"
            : frames.some((f) => f.owner !== null && f.how === "wrap")
              ? "wrapped"
              : "literal";
    let need: Need;
    let prelude: string[] = [];
    if (ext.size > 0 || readsHelper) {
      // A name a `using` picked as setup binds (`using Dates` for a test that reads `Dates.Hour` and
      // `DateTime`) needs no other line.
      const bySetup = new Set(
        setup.flatMap((x) => (x.k === "using" && WHOLE_USING.test(slice(src, x.s, x.e)) ? (x.mods ?? []).flatMap((m) => [...(exports?.get(m) ?? [])]) : [])),
      );
      const wanted = new Set([...ext, ...macros].filter((n) => !bySetup.has(n)));
      // The helper files the program loads: each that defines a name the program reads (from outside the
      // file, a macro, a helper's module, or what a `using .Main: X` it picks binds), and each whose names
      // aren't known. Not the others: test/core.jl's `include("testenv.jl")` defines nothing that most
      // of its tests read, and running it is setup they don't need (#2924).
      const read = new Set([...ext, ...macros, ...held.flatMap((x) => x.use ?? []), ...fromMain.flatMap((x) => x.def ?? [])]);
      const kept = loaded.filter((l) => {
        const defined = helpers.defines(l.file);
        return defined === undefined || [...read].some((n) => defined.has(n));
      });
      const keptModules = new Set(kept.map((l) => l.module));
      const dropped = new Set(loaded.filter((l) => !kept.includes(l)).map((l) => l.module));
      const pkgs = usings(src, frames, setup, keptModules, wanted, { exports, dropped, named: false });
      const test = usesTest(testNames, text) ? ["using Test"] : [];
      if (!readsHelper && [...ext].every((n) => testNames.has(n))) {
        need = "Test";
        prelude = ["using Test"];
      } else if (hasInclude(frames) && (loaded.length === 0 || kept.length > 0)) {
        const loads = kept.flatMap((l) => (l.line === undefined ? [] : [l.line]));
        if (loads.length === 0) return { ...base, skip: "include", setup };
        need = "included";
        const helpersTest = test.length === 0 && kept.some((l) => helpers.needsTest(l.file)) ? ["using Test"] : [];
        prelude = [...test, ...helpersTest, ...loads, ...pkgs];
      } else if (
        pkgs.length > 0 ||
        [...ext].every((n) => bySetup.has(n) || testNames.has(n)) ||
        // The file's lines bind none of the names, by their packages' exports: the reader took a local
        // name for one from outside (`where {Inner}`), and Julia's run of the program says which it is.
        (exports !== undefined && usings(src, frames, setup, keptModules, wanted, { dropped }).length > 0)
      ) {
        need = "package";
        prelude = [...test, ...pkgs];
      } else if (loaded.length > 0) {
        // The helper files before the test define none of the names either: the reader took a local name
        // for one from outside (test/tuple.jl:903's `where N`), as above.
        need = plain();
        prelude = test;
      } else {
        return { ...base, skip: "unresolved", setup };
      }
    } else need = plain();
    const globals = [...new Set([...held.flatMap((x) => x.glob ?? []), ...(need === "included" ? ["include"] : [])])].sort();
    const text_ = [header(base.id, st.k, source), ...prelude, tree === undefined ? text : atTestDir(text, tree, shape.path), ""].join("\n");
    return { ...base, need, program: text_, globals, setup, ...testLines(text_, own) };
  };

  visit(top, null, "top", []);
  for (const h of helped) out.push(fromCall(h));
  // `setup` is the assembly's, not the result's.
  return out.map(({ setup: _, ...x }: Extracted & { setup?: Stmt[] }) => x).sort((a, b) => a.line - b.line);
}
