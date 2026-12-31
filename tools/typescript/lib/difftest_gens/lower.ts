/**
 * lower's difftest generators and operations (#1995; ported from `tools/python/difftest_gens/lower.py`):
 * what only lower's operations reach, then `GENERATORS` and `CRATE`, one entry a line. The programs of
 * definitions and of M5's statements that `lowerrun` mixes are `common.ts`'s (`genDefRunProgram`,
 * `genM5RunProgram`), as they are `common.py`'s in Python. Each draws as its Python namesake does,
 * choice for choice; text is built as strings (all ASCII), each list whole before its index is drawn.
 */
import { cratePath } from "../crate_dirs.ts";
import { type Choices, choose, type Generator, genDefRunProgram, genM4Program, genM5RunProgram, intBytes, ix, joined, textInt } from "./common.ts";
import type { Crate } from "./index.ts";

/**
 * Up to three mutable instances, each field set to a number or to one of them, bare, in a tuple or in an
 * immutable struct, so that they often hold themselves; then each printed (#836).
 */
export function cyclicPrints(c: Choices): string[] {
  const count = 1n + c.draw(2);
  const one = () => `c${c.draw(count - 1n)}`;
  const held = () => ix(["1", one(), `(${one()},)`, `(${one()}, 2)`, `K(${one()})`, `K((${one()}, :s))`, `(K(${one()}), ${one()})`], c.draw(6));
  const stmts = ["mutable struct C\n    x\n    y\nend", "struct K\n    x\nend"];
  for (let k = 0n; k < count; k++) stmts.push(`c${k} = C(0, 0)`);
  for (let k = 0n; k < count; k++) {
    stmts.push(`c${k}.x = ${held()}`);
    if (c.draw(1) !== 0n) stmts.push(`c${k}.y = ${held()}`);
  }
  for (let k = 0n; k < count; k++) stmts.push(`println(c${k})`);
  stmts.push(`println(${held()})`);
  stmts.push(`println(${one()}.x)`);
  return stmts;
}

/**
 * Programs that ask about types (#740, layer 3b): up to three abstract types and two structs, each under a
 * builtin abstract type or one defined before it; then `typeof(v)`, `isa(v, T)`, `v isa T`, `S <: T`,
 * `S >: T` and chains of type comparisons printed, over values (integers, floats, `Bool`s, `nothing`, tuples,
 * the structs' instances, built with an integer or a float the converting constructor converts, functions, symbols, tuples that
 * hold types, #1004) and types (builtin, concrete and abstract, `Function`, `Symbol`, curly ones
 * (`Union{…}`, `Tuple{…}`, `Type{Int}`, nested), and the defined ones). A type's own type (`typeof(Int)`,
 * its kind). A struct's field by its name (`S0(3).x`), and its type (`fieldtype(S0, 1)`,
 * `fieldtype(S0, :x)`), and `fieldtype` of tuples and unions (#836). `convert(T, v)` among Int64, Float64
 * and Bool, to abstract types, whether or not `v` is in them, and to `Union{Nothing, T}` (#836; an inexact
 * one is an `InexactError`). Type assertions that hold, `v::T` and `typeassert(v, T)` (#2080). A quarter of
 * them also print mutable structs whose fields hold one another, bare, in tuples and in structs
 * (`cyclicPrints`, #836). Now and then a type is called (#1052). Now and then it ends with a `TypeError`
 * (`isa`, a type comparison or a type assertion given a value that isn't a type, or a type assertion that fails), a
 * `FieldError`, or a local's type declared twice. Now and then a curly is called,
 * `Tuple{Int, Real}((2.0, 1))` (#2089). Typed locals in a function (#2080): `local x::T = v`, `x::T = v`,
 * or the declaration after the assignment, assigned again now and then, with `convert`'s types and values.
 */
export function genTypeRunProgram(c: Choices): bigint {
  const abstract = ["Any", "Real", "Number", "Integer", "Signed", "AbstractFloat"];
  const types = [
    ...abstract,
    ...["Int", "Int64", "Bool", "Float64", "Nothing", "Function", "Unsigned", "Union{Int, Bool}", "Union{Nothing, Float64}", "Tuple{}", "Tuple{Int, Bool}", "Tuple{Integer, Any}"],
    ...["Type{Int}", "Union{Int, Tuple{Bool}}", "Symbol", "Union{Symbol, Nothing}", "Tuple{Type{Int}, Int}"],
    ...["Tuple{DataType, Int}", "Tuple{Type, Any}", "Tuple{Union{Type{Bool}, Tuple{Type{Int}}}, Int}"],
  ];
  const values = ["1", "-7", "2.5", "true", "nothing", "(1, true)", "(2.0,)", "((1, 2), nothing)", "+", "isa", "println"];
  values.push(":x", "(:a, 1)", "(Int, 1)", "(Union{Int, Bool}, 1)", "(Union{}, 1)", "((Int,), 2)");
  const stmts: string[] = [];
  for (let k = 0n, n = c.draw(3); k < n; k++) {
    const name = `A${k}`;
    stmts.push(`abstract type ${name} <: ${ix(abstract, c.draw(abstract.length - 1))} end`);
    abstract.push(name);
    types.push(name);
  }
  const structs: string[] = [];
  for (let k = 0n, n = c.draw(2); k < n; k++) {
    const name = `S${k}`;
    stmts.push(`struct ${name} <: ${ix(abstract, c.draw(abstract.length - 1))}\n    x::Int\nend`);
    types.push(name);
    const form = ix(["(%d)", "(%d.0)", "(%d.5)"], c.draw(2));
    values.push(name + form.replace("%d", String(c.draw(9))));
    structs.push(name);
  }
  const ty = () => ix(types, c.draw(types.length - 1));
  const typeComparison = () => ix(["<:", ">:"], c.draw(1));
  const val = () => ix(values, c.draw(values.length - 1));
  const convTypes = ["Int", "Int64", "Float64", "Bool", "Real", "Number", "Any", "Integer", "Signed"];
  convTypes.push("AbstractFloat", "Union{Nothing, Int}", "Union{Nothing, Float64}", "Union{Bool, Nothing}");
  convTypes.push("Union{Nothing, Integer}", "Union{Signed, Nothing}", "Union{Nothing, AbstractFloat}");
  const convValues = ["1", "0", "-7", "2.5", "2.0", "0.0", "-0.0", "1.0", "true", "false", "9007199254740993"];
  for (let i = 1n + c.draw(5); i > 0n; i--) {
    const k = c.draw(9);
    if (k === 0n) stmts.push(`println(typeof(${c.draw(2) !== 0n ? val() : ty()}))`);
    else if (k === 1n) stmts.push(`println(isa(${val()}, ${ty()}))`);
    else if (k === 2n) stmts.push(`println(${val()} isa ${ty()})`);
    else if (k === 3n) stmts.push(`println(${ty()} ${typeComparison()} ${ty()})`);
    else if (k === 4n && structs.length) stmts.push(`println(${ix(structs, c.draw(structs.length - 1))}(${c.draw(9)}).x)`);
    else if (k === 5n) stmts.push(`println(convert(${ix(convTypes, c.draw(convTypes.length - 1))}, ${ix(convValues, c.draw(convValues.length - 1))}))`);
    else if (k === 6n && structs.length) {
      const s = ix(structs, c.draw(structs.length - 1));
      const of = ix(
        [
          s,
          s,
          `Tuple{${s}, Int}`,
          `Union{${s}, Nothing}`,
          `Union{${s}, Tuple{Bool}}`,
          `Union{${s}, Tuple{Union{Int, Nothing}, ${s}}}`,
          `Union{${s}, Type{Int}}`,
          `Union{Type{${s}}, Union{Type{Bool}, ${s}}}`,
        ],
        c.draw(7),
      );
      stmts.push(`println(fieldtype(${of}${of.startsWith("Tuple") ? ", 1))" : ix([", 1))", ", :x))"], c.draw(1))}`);
    } else if (k === 7n) {
      const of = ix(
        [
          "Tuple{Int, Bool}",
          "Tuple",
          "Tuple{Tuple{}, Type{Int}}",
          "Union{Tuple{Int, Real}, Tuple{Bool, Symbol, Any}}",
          "Union{Nothing, Tuple{Union{Int, Bool}, Float64}}",
          "Union{Type{Int}, Tuple{Bool, Int}}",
          "Union{Tuple, Type{Bool}, Type{Int}}",
        ],
        c.draw(6),
      );
      stmts.push(`println(fieldtype(${of}${ix([", 1))", ", 2))"], c.draw(1))}`);
    } else if (k === 8n) {
      // A type assertion that holds (#2080): against the value's own type, a union with it, or `Any`; its
      // value's type printed (Julia can't print an instance of a struct under a number type).
      const v = val();
      stmts.push(ix([`println(typeof((${v})::typeof(${v})))`, `println(typeof(typeassert(${v}, Union{typeof(${v}), ${ty()}})))`, `println(typeof((${v})::Any))`], c.draw(2)));
    } else if (k === 9n) {
      // A typed local (#2080), declared with its value, alone or after the first assignment, or as
      // `x::T = v`; assigned again now and then; its value and its type printed, and what the assignment
      // gave. An inexact conversion is an `InexactError`.
      const t = ix(convTypes, c.draw(convTypes.length - 1));
      const cv = () => ix(convValues, c.draw(convValues.length - 1));
      const name = `tl${stmts.length}`;
      const body = ix([[`local x::${t} = ${cv()}`], [`x = ${cv()}`, `local x::${t}`], [`x::${t} = ${cv()}`]], c.draw(2));
      if (c.draw(1) !== 0n) body.push(`y = (x = ${cv()})`);
      else body.push("y = x");
      body.push("(x, typeof(x), y)");
      stmts.push(`function ${name}()\n    ${body.join("\n    ")}\nend\nprintln(${name}())`);
    } else stmts.push(`println(${ty()} ${typeComparison()} ${ty()} ${typeComparison()} ${ty()})`);
  }
  if (c.draw(4) === 0n) {
    // A type called, by its name or as a parameter's value (#1052), but no struct: one under a number type
    // differs from Julia (#1070, #1071).
    const t = types.filter((x) => !structs.includes(x));
    const v = values.filter((x) => !x.startsWith("S"));
    const f = ix(t, c.draw(t.length - 1));
    const x = ix(v, c.draw(v.length - 1));
    if (c.draw(1) !== 0n) {
      stmts.push("mk(T, x) = T(x)");
      stmts.push(`println(mk(${f}, ${x}))`);
    } else stmts.push(`println(${f}(${x}))`);
  }
  if (c.draw(4) === 0n) {
    // A curly called (#2089): a tuple type of one or two element types called with a tuple, each element
    // converted to its type or the conversion's error, with a definition before it or none (#2435).
    const el = ["Int", "Float64", "Bool", "Real", "Integer", "Any", "Union{Nothing, Int}"];
    const ev = ["1", "0", "2.0", "2.5", "true", "nothing", "-3"];
    const k = 1n + c.draw(1);
    const ts = joined(k, ", ", () => ix(el, c.draw(el.length - 1)));
    const vs = joined(k, ", ", () => ix(ev, c.draw(ev.length - 1)));
    stmts.push(`println(Tuple{${ts}}((${vs},)))`);
  }
  if (c.draw(3) === 0n) stmts.push(...cyclicPrints(c));
  if (c.draw(7) === 0n) {
    const errors = ["isa(1, 3)", "Int <: 2", "2 <: Int", "Int >: 2", "2 >: Int",
      "isa(nothing, 1.5)", "(1, 2).x", "nothing.y", structs.length ? "(S0(1)).y" : "true.z"];
    errors.push("fieldtype(Tuple{Int, Bool}, 3)", "fieldtype(Int, 1)", structs.length ? "fieldtype(S0, 2)" : "fieldtype(Bool, 0)", "fieldtype(3, 1)");
    errors.push("fieldtype(Type{Int}, 1)", "fieldtype(Union{Int, Tuple{Bool}}, :x)", "fieldtype(Real, 1)", "fieldtype(Tuple, -1)", "fieldtype(Tuple{}, 1.5)");
    errors.push("fieldtype(Union{Type{Int}, Type{Bool}}, :x)", "fieldtype(Union{Type{Int}, Tuple{Bool}}, 2)", "fieldtype(Union{Type{Int}, Bool}, 1.0)");
    errors.push("fieldtype(Union{Type{Int}, Bool}, :x)", `(${val()})::Union{}`, `(${val()})::Tuple{}`, "1::2", "typeassert(nothing, 1.5)");
    errors.push(`function tw()\n    local x::Int = 1\n    local x::${ix(["Int", "Float64"], c.draw(1))} = 2\n    x\nend`);
    stmts.push(ix(errors, c.draw(errors.length - 1)));
  }
  return textInt(stmts.join("\n"));
}

/**
 * Programs with closures to run (#1578): anonymous functions (`x -> …`, `(x, y) -> …`, typed parameters,
 * `function (x) … end`) assigned to globals, a closure passed to a function, a local function in a `let`,
 * a closure in a method's body and in another closure's body, a tuple of closures; then calls of them,
 * printed; and calls whose callee is an expression (#1659): a closure where it stands, a tuple's element,
 * a call's result, a branch's value. Each closure's type is named from Main's counter, so the order of
 * statements matters to the names, which print now and then (`println(f)`, its type, in a tuple). No
 * closure reads a variable of an enclosing scope (captures aren't lowered yet). Now and then the program
 * ends in a call that has no method (#1661): an anonymous function called with too many arguments or one
 * its typed parameter doesn't take, a local function of one or two methods (#1732) with too many, a
 * struct's instance called, a call method (#1850) with an argument it doesn't take, or a value that isn't
 * callable (#1801); `run` compares the exception by its name, `MethodError`. A local function in a `let`
 * has a second method now and then, on the same closure type (#1732). A struct has a call method now and
 * then (#1850), with or without a default. A method or anonymous function destructures a parameter now and
 * then (#2079), plain, nested, typed, with a default or splatted; or one of its names clashes, 1.14's
 * lowering error. A method declares an argument's name now and then (#1054): in a scope of its own, which
 * runs, or as its own `local` or `global`, 1.14's lowering error.
 */
export function genClosureRunProgram(c: Choices): bigint {
  const small = () => String(c.draw(9));

  const body = (params: string[]): string => {
    const p = () => ix(params, c.draw(params.length - 1));
    const forms = [`${p()} + ${small()}`, `${p()} * ${small()} - ${small()}`, `div(${p()}, 2)`, `rem(${p()}, 3)`, `(${p()} < ${small()})`, `-${p()}`];
    if (params.length > 1) forms.push(`${params[0]} - ${params[1]}`);
    return choose(c, forms);
  };

  const anon = (name: string): string => {
    const k = c.draw(4);
    if (k === 0n) return `${name} = x -> ${body(["x"])}`;
    if (k === 1n) return `${name} = (x, y) -> ${body(["x", "y"])}`;
    if (k === 2n) return `${name} = (x::Int) -> ${body(["x"])}`;
    if (k === 3n) return `${name} = function (x)\n    ${body(["x"])}\nend`;
    return `${name} = x -> (inner = y -> ${body(["y"])}; inner(x) + 1)`;
  };

  const stmts: string[] = [];
  for (let k = 0n, n = 1n + c.draw(3); k < n; k++) {
    const name = `f${k}`;
    const form = c.draw(5);
    if (form <= 2n) {
      const stmt = anon(name);
      stmts.push(stmt);
      const two = stmt.includes("(x, y)");
      const s = small();
      stmts.push(`println(${name}(${(two ? [s, s] : [s]).join(", ")}))`);
      // Printed (layer 3): its name, its type, or shown in a tuple.
      if (c.draw(1) !== 0n) stmts.push(choose(c, [`println(${name})`, `println(typeof(${name}))`, `println((${name}, 1))`]));
    } else if (form === 3n) {
      const shown = choose(c, ["", "\n    println(g)", "\n    println(typeof(g))"]);
      // A second method now and then (#1732): both on the one type.
      const more = c.draw(1) !== 0n ? `\n    g(z, w) = ${body(["z", "w"])}\n    println(g(${small()}, ${small()}))` : "";
      stmts.push(`let a = ${small()}\n    g(z) = ${body(["z"])}${more}\n    println(g(${small()}))${shown}\nend`);
    } else if (form === 4n) {
      stmts.push(`function h${name}(a)\n    k = x -> ${body(["x"])}\n    k(a) + 1\nend`);
      stmts.push(`println(h${name}(${small()}))`);
    } else {
      stmts.push("function ap(f, v)\n    f(v)\nend");
      stmts.push(`println(ap(x -> ${body(["x"])}, ${small()}))`);
    }
  }
  if (c.draw(3) === 0n) stmts.push(`pair = (x -> x + 1, x -> x * 2)\nsecond = pair[2]\nprintln(second(${small()}))`);
  // A callee that is an expression (#1659): a closure called where it stands, an element of a tuple, a
  // call's result, a branch's value.
  for (let i = c.draw(2); i > 0n; i--) {
    const k = c.draw(4);
    if (k === 0n) stmts.push(`println((x -> ${body(["x"])})(${small()}))`);
    else if (k === 1n) stmts.push(`fs = (x -> ${body(["x"])}, (x, y) -> ${body(["x", "y"])})\nprintln(fs[2](${small()}, ${small()}) + fs[1](${small()}))`);
    else if (k === 2n) stmts.push(`mk(a) = x -> ${body(["x"])}\nprintln(mk(${small()})(${small()}))`);
    else if (k === 3n) stmts.push(`println((${choose(c, ["true", "false"])} ? (x -> ${body(["x"])}) : (y -> ${body(["y"])}))(${small()}))`);
    else stmts.push(`nest() = () -> z -> ${body(["z"])}\nprintln(nest()()(${small()}))`);
  }
  // A method on a struct's objects now and then (#1850), with no name, its callee read as `q`: a typed or
  // untyped parameter, a default that reads the object, the `function` form beside `(::C)(x)`, a recursion
  // through the object; then calls, printed.
  if (c.draw(2) === 0n) {
    const k = c.draw(3);
    stmts.push("struct C\n    k::Int\nend");
    let calls: string[];
    if (k === 0n) {
      stmts.push(`(q::C)(x) = q.k + ${body(["x"])}`);
      calls = [`C(${small()})(${small()})`];
    } else if (k === 1n) {
      stmts.push(`(q::C)(x::Int, y = ${choose(c, [small(), "q.k", "x + 1"])}) = q.k * x + y`);
      calls = [`C(${small()})(${small()})`, `C(${small()})(${small()}, ${small()})`];
    } else if (k === 2n) {
      stmts.push(`function (q::C)(x, y)\n    q.k + ${body(["x", "y"])}\nend\n(::C)(x::Bool) = !x`);
      calls = [`C(${small()})(${small()}, ${small()})`, `C(1)(${choose(c, ["true", "false"])})`];
    } else {
      stmts.push("(q::C)(n::Int) = n <= 0 ? q.k : q(n - 1) + 1");
      calls = [`C(${small()})(${small()})`];
    }
    stmts.push(`println(${calls.join(', " ", ')})`);
  }
  // A destructured parameter now and then (#2079): plain, nested, `_` and typed, with a default, splatted,
  // in an anonymous function; or a name that clashes, with an argument, a static parameter or another
  // destructured name: 1.14's lowering error, which ends the run.
  if (c.draw(3) === 0n) {
    const k = c.draw(6);
    if (k === 0n) stmts.push(`d((a, b)) = ${body(["a", "b"])}`, `println(d((${small()}, ${small()})))`);
    else if (k === 1n) stmts.push("d((a, (b, c)), x) = a + b * c - x", `println(d((${small()}, (${small()}, ${small()})), ${small()}))`);
    else if (k === 2n) stmts.push(`d((_, b)::Tuple{Int, Int}) = ${body(["b"])}`, `println(d((${small()}, ${small()})))`);
    else if (k === 3n) stmts.push(`d(x, (a, b) = (${small()}, ${small()})) = x * a + b`, `println(d(${small()}), " ", d(${small()}, (${small()}, ${small()})))`);
    else if (k === 4n) stmts.push(`d((a, b)...) = ${body(["a", "b"])}`, `println(d(${small()}, ${small()}))`);
    else if (k === 5n) stmts.push(`dg = ((a, b), c) -> ${body(["a", "b", "c"])}`, `println(dg((${small()}, ${small()}), ${small()}))`);
    else stmts.push(choose(c, ["d((a, a)) = a", "d(a, (a, b)) = a", "d(x, (T, b)) where T = x", "d((a, b), (c, a)) = a", "dg = ((a, b), a) -> a"]));
  }
  // A method's own declaration of an argument's name now and then (#1054): in a scope of its own (a `let`,
  // a `for`, a local function), which runs; or the method's own `local` or `global` of it, the callee's
  // or a lambda's too, 1.14's lowering error, which ends the run.
  if (c.draw(4) === 0n) {
    const k = c.draw(3);
    if (k === 0n) stmts.push(`e(x) = let\n    local x = ${small()}\n    x\nend`, `println(e(${small()}))`);
    else if (k === 1n) stmts.push(`function e(x)\n    s = x\n    for i in 1:2\n        local x = i\n        s += x\n    end\n    s\nend`, `println(e(${small()}))`);
    else if (k === 2n) stmts.push(`function e(x)\n    k(y) = (local x = y; x + 1)\n    k(x)\nend`, `println(e(${small()}))`);
    else stmts.push(choose(c, ["e(x) = (local x = 1; x)", "e(x, y) = (local y; x)", "e(x) = (global x; 1)", "(q::Int)(y) = (local q; y)", "eg = x -> (local x; 1)", "e(x::T) where T = (local x, T; 1)"]));
  }
  // A call with no method (#1661), which ends the run.
  if (c.draw(3) === 0n) {
    const k = c.draw(5);
    // A call method (#1850) its argument's type doesn't match.
    if (k === 5n) stmts.push(`struct BadC end\n(q::BadC)(x::Int) = x\nBadC()(${small()}.5)`);
    else if (k === 4n) {
      // A value that isn't callable, called in a method (#1801): a number's and a range's hints.
      const v = choose(c, [small(), `${small()}.5`, "true", "nothing", `(${small()}, 2.5)`, `1:${small()}`, ":x", '"a"', "'c'"]);
      stmts.push(`nc(f) = f(${small()})\nnc(${v})`);
    } else if (k === 0n) stmts.push(`bad = x -> ${body(["x"])}\nbad(${small()}, ${small()})`);
    else if (k === 3n) {
      // A local function of one or two methods (#1732), called with three arguments: the methods match
      // different counts, so their order doesn't rest on Julia's method table (#690).
      const more = c.draw(1) !== 0n ? `\n    bad(z, w) = ${body(["z", "w"])}` : "";
      stmts.push(`let\n    bad(z) = ${body(["z"])}${more}\n    bad(${small()}, ${small()}, ${small()})\nend`);
    } else if (k === 1n) stmts.push(`bad = (x::Int) -> ${body(["x"])}\nbad(${small()}.5)`);
    else stmts.push(`struct Bad end\nBad()(${small()})`);
  }
  stmts.push("nothing");
  return textInt(`${stmts.join("\n")}\n`);
}

/**
 * For lowering's runs: a quarter programs with definitions (`genDefRunProgram`), a quarter with closures
 * (`genClosureRunProgram`, #1578), the rest M5's.
 */
export function genLowerRunProgram(c: Choices): bigint {
  const k = c.draw(3);
  if (k === 0n) return genDefRunProgram(c);
  if (k === 1n) return genClosureRunProgram(c);
  return genM5RunProgram(c);
}

/**
 * Indexed assignment (#2090, #2457): two instances of a mutable struct whose `getindex`, `setindex!`,
 * `firstindex` and `lastindex` print what they are given (one index, several, and the dimension asked);
 * then up to five statements, at top level or in a function of the two, each `a[I…] = v`, `a[I…] op= v`,
 * a chain `a[I…] = b[J…] = v` or `a[I…] = x = v` (`x` printed), or `r = (a[I…] = v)` or
 * `r = (a[I…] += v)`. The object is a name or a call that prints; an index a literal, a name, a call that prints, `end` or `begin`
 * (sometimes less one), or a splat of a tuple, named or printed. A value is a literal, a name, a call
 * that prints, or another instance's index read. JuliaLowering's order shows in what is printed.
 * Each program adds four methods to Base's functions in the oracle's one process: cheap for a run (500
 * cases in about 4 s), but a case that differs is shrunk through many more programs, and Julia then
 * grew past 5 GB in 20 minutes (#2090), so look for differences under `tools/shell/probe.sh --mem`.
 */
export function genIndexRunProgram(c: Choices): bigint {
  const lit = () => String(1n + c.draw(2));
  const obj = () => ix(["g", "h", "p(g)", "p(h)"], c.draw(3));
  const index = (): string =>
    ix([lit(), "i", `p(${lit()})`, "end", "begin", "end - 1", "s...", "p(s)...", `(${lit()},)...`], c.draw(8));
  const indices = () => joined(1n + c.draw(2), ", ", index);
  const value = (): string => ix([lit(), "i", `p(${lit()})`, `${ix(["g", "h"], c.draw(1))}[${lit()}]`], c.draw(3));
  const op = () => ix(["+=", "-=", "*="], c.draw(2));
  const stmt = (): string => {
    const k = c.draw(4);
    if (k === 0n) return `${obj()}[${indices()}] = ${value()}`;
    if (k === 1n) return `${obj()}[${indices()}] ${op()} ${value()}`;
    if (k === 2n) {
      const inner = c.draw(1) === 0n ? `${obj()}[${indices()}]` : "x";
      const last = c.draw(3) === 0n ? `${obj()}[${indices()}] ${op()} ${value()}` : value();
      return `${obj()}[${indices()}] = ${inner} = ${last}${inner === "x" ? "\nprintln(x)" : ""}`;
    }
    // `r = (a[I…] = v)` is a chain whose first left side is a name, which 1.14 lowers as one chain, `v`
    // first (#2603): so its indices are any, `end`, `begin` and splats too, and `v` may be a name.
    if (c.draw(1) === 0n) return `r = (${obj()}[${indices()}] = ${value()})\nprintln(r)`;
    const plain = () => joined(1n + c.draw(1), ", ", () => ix([lit(), "i", `p(${lit()})`, "s..."], c.draw(3)));
    return `r = (${obj()}[${plain()}] += ${value()})\nprintln(r)`;
  };
  const stmts = joined(1n + c.draw(4), "\n", stmt);
  const head = [
    "mutable struct G\n    x::Int\nend",
    "Base.getindex(g::G, i...) = (println(\"get \", i); g.x)",
    "Base.setindex!(g::G, v, i...) = (println(\"set \", v, \" \", i); g.x = v; g)",
    "Base.firstindex(g::G) = (println(\"first\"); 1)",
    "Base.firstindex(g::G, d) = (println(\"first \", d); 1)",
    "Base.lastindex(g::G) = (println(\"last\"); 3)",
    "Base.lastindex(g::G, d) = (println(\"last \", d); 2)",
    "p(v) = (println(\"p \", v); v)",
    "g = G(1)\nh = G(2)\ns = (1, 2)\ni = 2\nx = 0",
  ].join("\n");
  const body = c.draw(2) === 0n ? `function f(g, h)\n${stmts}\n(g, h)\nend\nprintln(f(g, h))` : stmts;
  return textInt(`${head}\n${body}\nprintln(g, h)\n`);
}

/** Which of x, y, z and i are globals before the TLE, as a bitmask (#334). */
export const genScopeKnown: Generator = (c) => c.draw(15);

/**
 * One top-level expression over M5's scope constructs (#334): assignments, compound ones, reads, `local`
 * and `global` (with and without values), destructuring (`a, b = v`, nested, and after `local` or
 * `global`, #378), `let` (no, one or two bindings), `for` (one or two specs, over `1:2`, some `outer`,
 * #338), `while false`, `if` and `begin`, nested, and powers by a negative literal, calls of `literal_pow`
 * whose base assigns (#940). Loops end, so that Julia's include does.
 */
export function genScopeTle(c: Choices): bigint {
  const name = () => ix(["x", "y", "z", "i"], c.draw(3));
  const expr = () => ix([name(), "1", `${name()} + 1`, `(${name()} = 1)^-1`], c.draw(3));
  const block = (depth: bigint): string => joined(c.draw(2), "\n", () => stmt(depth));
  const pattern = () => ix([`${name()}, ${name()}`, `(${name()}, (${name()}, ${name()}))`, `${name()},`], c.draw(2));

  const stmt = (depth: bigint): string => {
    const k = depth > 0n ? c.draw(10) : c.draw(4);
    if (k === 0n) {
      if (c.draw(3) === 0n) {
        // Now and then from a tuple literal, short of the pattern too (Julia's syntax error).
        const rhs = ix([expr(), `(${expr()},)`, "(1, 2)"], c.draw(2));
        return `${pattern()} = ${rhs}`;
      }
      return `${name()} = ${expr()}`;
    }
    if (k === 1n) return name() + ix([" += 1", " ^= -1"], c.draw(1));
    if (k === 2n) return name();
    if (k === 3n) return `local ${ix([name(), `${name()} = ${expr()}`, `${name()}, ${name()}`, `${pattern()} = ${expr()}`, `${name()} ^= -1`], c.draw(4))}`;
    if (k === 4n) return `global ${ix([name(), `${name()} = ${expr()}`, `${pattern()} = ${expr()}`, `${name()} ^= -1`], c.draw(3))}`;
    if (k === 5n) {
      const binds = ix(["", ` ${name()}`, ` ${name()} = ${expr()}`, ` ${name()} = ${expr()}, ${name()}`], c.draw(3));
      return `let${binds}\n${block(depth - 1n)}\nend`;
    }
    if (k === 6n) {
      const outer = ix(["", "outer "], c.draw(2) === 0n ? c.draw(1) : 0n);
      let specVar = outer + name();
      if (c.draw(3) === 0n) specVar = `(${name()}, ${name()})`;
      const specs = `${specVar} = 1:2${ix(["", `, ${name()} = 1:2`], c.draw(1))}`;
      return `for ${specs}\n${block(depth - 1n)}\nend`;
    }
    if (k === 7n) return `while false\n${block(depth - 1n)}\nend`;
    if (k === 8n) return `if true\n${block(depth - 1n)}\nelse\n${block(depth - 1n)}\nend`;
    return `begin\n${block(depth - 1n)}\nend`;
  };

  return textInt(stmt(1n + c.draw(2)));
}

/**
 * Structs with parameters (#1702): up to two abstract types, then one or two structs, each with one or two
 * parameters, plain or bounded by a name (a builtin abstract type or one defined before), under `Any` or one
 * of those types, mutable or not, its fields typed by a parameter, a name, a union or nothing. Then printed:
 * a struct's name, its type (`UnionAll`), its instance at arguments in or out of the bounds (declared
 * builtin types, another struct's instance), that instance's type, and whether two instances are the same
 * (`===`). An argument outside its bound ends the run with Julia's `TypeError`. Default constructors are
 * #1703's, so no value is built.
 */
function genParamRunProgram(c: Choices): bigint {
  const abstract = ["Real", "Number", "Integer", "Signed", "AbstractFloat", "Any"];
  // Declared types only: `instantiate_struct` doesn't take `Any`, a union, a tuple or `Type{…}` yet.
  const args = ["Int", "Int64", "Float64", "Bool", "String", "Nothing", "Real", "Integer", "Symbol", "Number", "Signed", "AbstractFloat"];
  const stmts: string[] = [];
  const supers: string[] = [];
  for (let k = 0n, n = c.draw(2); k < n; k++) {
    const name = `A${k}`;
    stmts.push(`abstract type ${name} <: ${ix(abstract, c.draw(abstract.length - 1))} end`);
    abstract.push(name);
    supers.push(name);
  }
  const structs: [string, number][] = [];
  for (let k = 0n, n = 1n + c.draw(1); k < n; k++) {
    const name = `P${k}`;
    const ps = ["T", "U"].slice(0, 1 + Number(c.draw(1)));
    const bounded = ps.map((p) => (c.draw(1) !== 0n ? p : `${p}<:${ix(abstract, c.draw(abstract.length - 1))}`));
    const sup = supers.length && c.draw(1) !== 0n ? ` <: ${ix(supers, c.draw(supers.length - 1))}` : "";
    const word = ix(["struct ", "mutable struct "], c.draw(1));
    const field = (i: bigint) => ix([`x${i}`, `x${i}::${ix(ps, c.draw(ps.length - 1))}`, `x${i}::Int`, `x${i}::Union{Int, Nothing}`], c.draw(3));
    let fields = "";
    for (let i = 0n, m = c.draw(2); i < m; i++) fields += `\n    ${field(i)}`;
    stmts.push(`${word}${name}{${bounded.join(", ")}}${sup}${fields}\nend`);
    structs.push([name, ps.length]);
    args.push(`${name}{Int${ps.length === 2 ? ", Bool}" : "}"}`);
  }
  const inst = (s: [string, number]) => {
    const xs: string[] = [];
    for (let i = 0; i < s[1]; i++) xs.push(ix(args, c.draw(args.length - 1)));
    return `${s[0]}{${xs.join(", ")}}`;
  };
  for (let j = 0n, n = 1n + c.draw(5); j < n; j++) {
    const s = structs[Number(c.draw(structs.length - 1))] as [string, number];
    const k = c.draw(4);
    if (k === 0n) stmts.push(`println(${s[0]})`);
    else if (k === 1n) stmts.push(`println(typeof(${s[0]}))`);
    else if (k === 2n) stmts.push(`println(typeof(${inst(s)}))`);
    else if (k === 3n) stmts.push(`println(${inst(s)} === ${inst(s)})`);
    else stmts.push(`println(${inst(s)})`);
  }
  return textInt(stmts.join("\n"));
}

/**
 * Programs for a broken pipe (#3844): one `let` block of up to four statements, each a `print` or `println` of
 * a counter, an `if` or a short loop around some, or a `try` with a `catch`, an `else` or a `finally` around
 * some, two deep at most. A handler prints too, so its own write can fail, and now and then throws what it
 * caught or divides by 0. Which writes were asked for shows in what is printed, whether or not they failed. A
 * quarter are M4's programs in one block, with no `try`, which the tree evaluator runs too.
 */
export function genPipeRunProgram(c: Choices): bigint {
  if (c.draw(3) === 0n) return textInt(`begin\n${Buffer.from(intBytes(genM4Program(c))).toString("utf8")}\nend\n`);
  let n = 0;
  const block = (depth: number, loop: boolean): string => {
    const out: string[] = [];
    for (let i = c.draw(2); i >= 0n; i--) out.push(statement(depth, loop));
    return out.join("\n");
  };
  const statement = (depth: number, loop: boolean): string => {
    n += 1;
    const k = depth > 0 ? c.draw(9) : c.draw(3);
    if (k <= 1n) return `print(${n})`;
    if (k === 2n) return `println(${n}, true)`;
    if (k === 3n) return c.draw(2) !== 0n ? "x = x + 1" : loop ? choose(c, ["break", "continue"]) : "div(1, 0)";
    if (k === 4n) return `if x < ${n}\n${block(depth - 1, loop)}\nelse\n${block(depth - 1, loop)}\nend`;
    if (k === 5n) return `if print(${n}) === nothing\n${block(depth - 1, loop)}\nend`;
    if (k === 6n) return `while x < ${n}\nx = x + 1\n${block(depth - 1, true)}\nend`;
    const body = block(depth - 1, loop);
    if (k === 7n) return `try\n${body}\nfinally\n${block(depth - 1, false)}\nend`;
    const handler = block(depth - 1, loop);
    // `throw(e)` and not `rethrow()`, which eval refuses in a `catch` (#3858).
    if (k === 8n) return `y = try\n${body}\n${n}\ncatch e\n${handler}\n${c.draw(5) === 0n ? "throw(e)" : n}\nend`;
    return `try\n${body}\ncatch\n${handler}\nelse\n${block(depth - 1, loop)}\nend`;
  };
  const body: string[] = [];
  for (let i = c.draw(3); i >= 0n; i--) body.push(statement(2, false));
  return textInt(`let x = 0, y = 0\n${body.join("\n")}\n(x, y)\nend\n`);
}

export const GENERATORS: Record<string, Generator> = {
  scopeknown: genScopeKnown,
  scopetle: genScopeTle,
  typerun: genTypeRunProgram,
  lowerrun: genLowerRunProgram,
  paramrun: genParamRunProgram,
  indexrun: genIndexRunProgram,
  piperun: genPipeRunProgram,
};

export const CRATE: Crate = {
  driver: `//${cratePath("lower")}/driver:lower_driver_unproved`,
  binary: `bazel-bin/${cratePath("lower")}/driver/lower_driver_unproved`,
  ops: {
    scopes: ["scopeknown", "scopetle"],
    // Indexed assignment's programs (#2090), run as `run` runs them.
    irun: ["indexrun"],
    run: ["lowerrun"],
    // The same programs run by the machine (#921): the other evaluator, which agrees.
    mrun: ["lowerrun"],
    // Structs with parameters (#1702), run as `run` runs them.
    params: ["paramrun"],
    types: ["typerun"],
    // Prints and `try` under a broken pipe (#3844): which writes fail, then the program.
    piped: ["pipemask", "piperun"],
  },
};
