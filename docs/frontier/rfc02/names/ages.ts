// Enumerate histories in lexical order. Each source operation comes with its
// edits to the model. Only AnTT evaluates those edits and answers the queries.
export type Script = { family: string; source: string; edits: string[]; queries: string[] };
type Op = [string, ...string[]];

function* words(alphabet: number, length: number): Generator<number[]> {
  if (length === 0) yield [];
  else for (let i = 0; i < alphabet; i++)
    for (const tail of words(alphabet, length - 1)) yield [i, ...tail];
}

function make(family: string, ops: Op[], reads: string[], queries: string[]): Script {
  return {
    family, source: [...ops.map(op => op[0]), ...reads].filter(Boolean).join("\n") + "\n",
    edits: ops.flatMap(op => op.slice(1)), queries,
  };
}

const marker = (index: number): Op => ["", "save " + index];
const snapshot: Op = ["w = Base.get_world_counter()", "save 1"];
const old = "(invoke 1)";
const enter = marker(0);
const indent = (s: string) => s.replace(/^/gm, "    ");
const print = (...exprs: string[]) => exprs.map(expr => "println(" + expr + ")").join("\n");
const bit = (expr: string) => expr + " ? 1 : 0";

// These functions read named globals. A pre-existing scan and an ordinary
// closure are called both before and after a scoped world switch.
function inside(ops: Op[], reads: string): Op {
  const body = [...ops.map(op => "@eval " + op[0]), reads].join("\n");
  return ["function trial()\n" + indent(body) + "\nend\ntrial()", "save 0", ...ops.flatMap(op => op.slice(1))];
}

function change(kind: number, value: number): Op {
  switch (kind) {
    case 0: return ["const C = " + value, "declare 1 (fixed " + value + ")"];
    case 1: return ["f() = " + value, "declare 2 (method " + value + ")"];
    case 2: return ["x = " + value, "write 3 " + value];
    default: return ["t = " + value, "write 4 " + value];
  }
}

const initial: Op[] = [
  change(0, 11), change(1, 12), change(2, 13),
  ["global t::Int = 14", "declare 4 typed", "write 4 14"],
];
const scan: Op = ["function scan()\n" + indent(print("C", "f()", "x", "t")) + "\nend"];
const closure: Op = ["g = () -> scan()"];
const read = (p: string) => ["get " + p + " 1", "call " + p + " 2", "get " + p + " 3", "get " + p + " 4"];
const edits = (kinds: number[]) => kinds.map((k, i) => change(k, i + 21));

// Catch only the specified error class. Any other exception stops the case.
function attempt(expr: string, method = false) {
  return ["try", "    println(" + expr + ")", "catch err",
    "    err isa " + (method ? "MethodError" : "UndefVarError") + " || rethrow()",
    "    println(" + (method ? 1 : 0) + ")", "end"].join("\n");
}

function* frames() {
  for (const path of words(4, 4)) {
    const suffix = edits(path);
    yield make("direct", [...initial, scan, closure, ...suffix, enter],
      [print("C", "f()", "x", "t"), "scan()", "g()"], ["top", "caller", "closure"].flatMap(read));
    yield make("eval", [...initial, scan, closure, inside(suffix, "scan()\ng()\nBase.invokelatest(scan)\nscan()")],
      ["scan()"], ["caller", "closure", "latest", "caller", "top"].flatMap(read));
  }
  for (const path of words(4, 3)) for (let i = 0; i < 3; i++) {
    const suffix = edits(path);
    suffix.splice(i, 0, snapshot);
    yield make("invoke", [...initial, scan, closure, ...suffix, enter],
      ["scan()", "Base.invoke_in_world(w, scan)", "Base.invoke_in_world(w, g)", "g()"],
      ["top", old, old, "closure"].flatMap(read));
  }
}

// The generator itself reads at its definition. Its returned code runs in
// the caller. Vary both the definition point and which name it reads.
function* staged() {
  for (const path of words(2, 4)) for (let i = 0; i < 3; i++) for (const f of [false, true]) {
    const expr = f ? "f()" : "C";
    const ask = (p: string) => f ? "call " + p + " 2" : "get " + p + " 1";
    const ops = edits(path);
    ops.splice(i, 0, ["@generated baked(x) = " + expr, "save 2"],
      ["@generated deferred(x) = :(" + expr + ")"]);
    ops.splice(5, 0, snapshot);
    yield make("generated", [...initial.slice(0, 2), ...ops, enter],
      [print("baked(1)", "deferred(1)", "Base.invoke_in_world(w, deferred, 1)", expr)],
      [ask("(generator 2)"), ask("emitted"), ask(old), ask("top")]);
  }
}

function* late() {
  for (const [weak, typed, generic, prior, reverse, viaEval] of words(2, 6)) {
    const ops: Op[] = [];
    if (weak) ops.push(["global x", "declare 3 weak"]);
    if (typed) ops.push(["global t::Int", "declare 4 typed"]);
    if (generic) ops.push(["function f end"]);
    if (prior) ops.push(change(0, 8));
    const checks = [attempt("C"), attempt("f()", true), attempt("x"), attempt("t")];
    ops.push(["function scan()\n" + indent(checks.join("\n")) + "\nend"]);
    const suffix: Op[] = [change(0, 11), change(1, 12), change(2, 13),
      ["global t::Int = 14", "declare 4 typed", "write 4 14"]];
    if (reverse) suffix.reverse();
    suffix.push(change(0, 21));
    if (viaEval) ops.push(inside(suffix, "scan()\nBase.invokelatest(scan)"));
    else ops.push(snapshot, ...suffix);
    yield make("late", ops, viaEval ? ["scan()"] : ["Base.invoke_in_world(w, scan)", "scan()"],
      (viaEval ? ["caller", "latest", "top"] : [old, "top"]).flatMap(read));
  }
}

function* imports() {
  const source: Op = ["module Src\nconst C = 11\nx = 13\nend", "declare 1 (fixed 11)", "write 3 13"];
  const importC: Op = ["import .Src: C", "declare 5 (link 1)"];
  const importX: Op = ["import .Src: x", "declare 6 (link 3)"];
  const inspect: Op = ["function scan()\n" + indent(attempt("C") + "\n" + attempt("x")) + "\nend"];
  const ask = (p: string) => ["get " + p + " 5", "get " + p + " 6"];
  for (const [c, x, ...path] of words(2, 5)) for (const viaEval of [true, false]) {
    const ops: Op[] = [source];
    if (c) ops.push(importC);
    if (x) ops.push(importX);
    ops.push(inspect);
    const suffix: Op[] = [];
    if (!c) suffix.push(importC);
    if (!x) suffix.push(importX);
    for (const [i, kind] of path.entries()) {
      const [expr, edit] = change(kind * 2, 21 + i);
      suffix.push([(viaEval ? "Src " : "@eval Src ") + expr, edit]);
    }
    if (viaEval) ops.push(inside(suffix, "scan()\nBase.invokelatest(scan)\nscan()"));
    else ops.push(snapshot, ...suffix);
    yield make("import", ops, viaEval ? ["scan()"] : ["Base.invoke_in_world(w, scan)", "scan()"],
      (viaEval ? ["caller", "latest", "caller", "top"] : [old, "top"]).flatMap(ask));
  }

  // With one unambiguous export, using and explicit import provide the same link.
  for (const path of words(2, 3)) for (const explicit of [true, false]) {
    const ops: Op[] = [["module Src\nexport A\nconst A = 11\nend", "declare 1 (fixed 11)"],
      [explicit ? "import .Src: A" : "using .Src", "declare 5 (link 1)"],
      ["f() = A"], ["g = () -> f()"], ...edits(path.map(k => k + 2)), enter];
    yield make("module", ops, [print("A", "f()", "g()")], ["get top 5", "get caller 5", "get closure 5"]);
  }
}

// A layout code stands for a complete schema. In the typed cases it also
// equals fieldcount. Comparing stamps distinguishes A → B → A from A → A.
function structure(layout: number, typed = false): Op {
  const fields = typed ? ["a::Int", "b::Int", "c::Int"].slice(0, layout).join("\n") :
    ["a", "b", "c", "a::Int"][layout - 1];
  return ["struct P\n" + indent(fields) + "\nend", "declare 7 (shape " + layout + ")"];
}

function* types() {
  for (const path of words(4, 3)) {
    yield make("identity", [structure(1), ["Old = P", "save 1"], ["p = P(1)"],
      ...path.map(n => structure(n + 1))],
      [print(...["Old === P", "typeof(p) === P", "typeof(Old(1)) === P"].map(bit))],
      Array(3).fill("sameType " + old + " top 7"));
  }
  for (const path of words(3, 3)) for (const viaEval of [true, false]) {
    const ops: Op[] = [structure(1, true), ["p = P(1)", "save 1"],
      ["scan() = println(fieldcount(P), \"\\n\", " + bit("typeof(p) === P") + ")"]];
    const suffix = path.map(n => structure(n + 1, true));
    if (viaEval) ops.push(inside(suffix, "scan()\nBase.invokelatest(scan)\nscan()"));
    else ops.push(snapshot, ...suffix);
    const ask = (p: string) => ["get " + p + " 7", "sameType (invoke 1) " + p + " 7"];
    yield make("fields", ops, viaEval ? ["scan()"] : ["Base.invoke_in_world(w, scan)", "scan()"],
      (viaEval ? ["caller", "latest", "caller", "top"] : [old, "top"]).flatMap(ask));
  }
}

// Only this family observes numeric deltas. Expand the hidden publications
// here too. A fresh generic has a binding. A typed struct has a weak name
// on first declaration, a type binding and two default constructor methods.
function* counters() {
  const typedStruct = (n: number, fresh = false): Op => {
    const [text, shape] = structure(n, true);
    return [text, ...(fresh ? ["declare 7 weak"] : []), shape,
      "declare 8 (method 1)", "declare 9 (method 1)"];
  };
  const imp: Op = ["import .Src: A", "declare 5 (link 6)"];
  for (const path of words(7, 3)) {
    const ops: Op[] = [["module Src\nconst A = 10\nend", "declare 6 (fixed 10)"],
      snapshot, change(0, 11), ["f() = 12", "declare 10 (fixed 2)", "declare 2 (method 12)"],
      ["global t::Int", "declare 4 typed"], typedStruct(1, true), imp];
    for (const [i, n] of path.entries()) {
      const choices = [change(0, 11), change(0, i + 21), change(1, i + 21), change(3, i + 21),
        typedStruct(1), typedStruct(2), imp];
      ops.push(choices[n]);
    }
    yield make("counter", ops, [print("Int(Base.get_world_counter() - w)", "C", "f()", "fieldcount(P)", "A")],
      ["elapsed 1", "get top 1", "call top 2", "get top 7", "get top 5"]);
  }
}

// Two calls to eval in one top-level expression. Only the macro asks the
// enclosing top-level frame to refresh. Read again in the next statement.
function* blocks() {
  for (const path of words(4, 2)) for (const macro of [false, true]) {
    const suffix = edits(path);
    const lines = suffix.map(([s]) => macro ? "@eval " + s : "Core.eval(@__MODULE__, :(" + s + "))");
    const body = indent([...lines, "scan()", "Base.invokelatest(scan)", "scan()"].join("\n"));
    const effects = suffix.flatMap(op => op.slice(1));
    if (macro) effects.push("save 0");
    else effects.unshift("save 0");
    yield make("block", [...initial, scan, ["begin\n" + body + "\nend", ...effects]],
      ["scan()"], ["caller", "latest", "caller", "top"].flatMap(read));
  }
}

// A pure generator cannot use a compatibility backdate. Contrast an
// ordinary function invoked at the same point in the binding history.
function* first() {
  for (const [weak, prior, twice] of words(2, 3)) {
    const ops: Op[] = [];
    if (weak) ops.push(["global C", "declare 1 weak"]);
    if (prior) ops.push(change(0, 9));
    ops.push(["@generated baked(x) = C", "save 2"], ["reader() = C"], snapshot, change(0, 11));
    if (twice) ops.push(change(0, 21));
    ops.push(["f() = 17", "declare 2 (method 17)"], enter);
    yield make("first", ops, [attempt("baked(1)"), attempt("Base.invoke_in_world(w, reader)"), print("C", "f()")],
      ["get (generator 2) 1", "get (invoke 1) 1", "get top 1", "call caller 2"]);
  }
}

export function* scripts(): Generator<Script> {
  yield* frames();
  yield* staged();
  yield* late();
  yield* imports();
  yield* types();
  yield* counters();
  yield* blocks();
  yield* first();
}
