# verne

Julia in [Rattle](https://github.com/anthropics/rattle): a new implementation of the core of the
[Julia](https://julialang.org) language, written in Rattle and verified as it is built.

- [Project overview](#project-overview): what Verne is, what runs, what's next, and the potential bugs
  it has found in Julia and Rattle.
- [Documentation](#documentation): every page in `docs/` and the other guides, by what you come for.
- [Building and running](#building-and-running).

## Project overview

*Last updated 2026-12-30 19:20 UTC. This section is refreshed at each milestone or barrier boundary, and at most every 8 hours.*

### What Verne is

Verne implements the core of Julia, following Julia 1.14 exactly, in Rattle. Rattle is a language
like Rust whose functions carry contracts, and its compiler proves them. So each part of Verne
comes with a written specification, and the build fails unless the code is proved to meet it.
The aim is a Julia whose behavior is pinned down in writing and checked, piece by piece, against
Julia itself. The reference is one build of Julia, 1.14.0-rc2: every expected output in the tests is
what that build prints.

### How a program runs

`verne FILE.jl` takes a source file through the same stages Julia does:

1. **Lexing and parsing** (`crates/verne/lexer`, `crates/verne/syntax`): source to a syntax tree,
   shaped like the one Julia's own parser (JuliaSyntax) builds.
2. **The AST** (`crates/verne/ast`): the tree as Julia's `Expr`. One table says how each kind of
   node (each `Expr` head) is read.
3. **Lowering** (`crates/verne/lower`): each statement to Julia's lowered form, a flat list of simple
   steps.
4. **Running** (`crates/verne/eval`): the lowered code is interpreted, with Julia's types
   (`crates/verne/types`), its method tables and multiple dispatch (`crates/verne/dispatch`), and its
   builtins. It can run in two ways, proved to give exactly the same results: one runs a call by
   calling itself (`verne --recursion`), and the other, the machine, which `verne` runs by default
   (#2847), keeps the waiting callers as data, so deep recursion doesn't depend on the host's stack. Output is written as it happens, not when the
   program ends.

**What a program asks of the world.** A running program never reaches outside itself directly.
Everything it needs from outside is a request to an *environment binding* that the host supplies:
writing output, making a new object, calling a C function (`ccall`), reading the integer behind a
pointer, reading Julia's world counter. The command line's binding carries the requests out. Test
bindings answer from a list fixed beforehand, or make a write fail, to check what the program does
then, and the proofs hold under every binding that keeps the rules. The design is
[ADR 0010](adr/0010-foreign-call-environment/README.md), and three of its cases shaped how values
behave: allocation is the binding's to answer
([case 0004](adr/0010-foreign-call-environment/0004-allocation.md)); a pointer is an object and a
byte offset, and only the binding knows its integer
([case 0007](adr/0010-foreign-call-environment/0007-pointer-model.md)); and Julia's world ages are
kept up to renaming ([case 0008](adr/0010-foreign-call-environment/0008-world-age-renaming.md)):
Verne promises where and in what order the world counter advances, not the numbers it shows, and a
run is proved to mean the same under any renaming that keeps the order.

**The reference evaluators.** Two more evaluators run a program as a tree, one before lowering and
one after it (lowering's `reval`). They are written to be read, never to be fast
([ADR 0011](adr/0011-plain-tree-evaluators/README.md)), and the evaluators above are proved against
them. They run under the same bindings as the rest, and for the statements lowering's proofs cover,
they are proved to end as the machine does under every binding that keeps the rules.
[crates/verne/eval/README.md](crates/verne/eval/README.md) and
[crates/verne/lower/README.md](crates/verne/lower/README.md) list each evaluator and its proofs.

Between lowering and running there is a place for a compiler: `crates/verne/xir` holds lowered
code in a form that compiler passes will be able to extend, with the step into it and back proved
to lose nothing. No pass uses it yet.

Supporting libraries do exact arithmetic (`nat`, `bigint`, `bigfloat`), testing (`check`, `expect`)
and timing (`bench`). [crates/README.md](crates/README.md) lists them all, by group.

### How it's checked

- **Proofs:** every function in the main crates is proved equal to its specification when it is
  built.
- **What the code may do:** every library is proved to end and never to panic. Each also says what
  its functions may do, and the build holds them to it: nothing beyond computing (`utf8`, `facts`),
  or allocating memory and nothing else, with no IO, no system call and no thread. The few functions
  at the edge that read files, read the clock or start a thread are named, each with its reason.
- **Tests:** every crate has tests of its own. Almost every test body is itself proved to end and
  never to panic, and a test moves to a proof where one can be made: many checks are now proved
  when the crate is built, and never run. Fuzzers run the libraries' laws on arbitrary input,
  and mutation testing (changing the code slightly and seeing that a test or proof notices) is
  recorded for the testing libraries.
- **Conformance programs:** 609 Julia programs whose output must match Julia's, 6 more of several
  files each, and 231 whose error messages must. Each program says how it is compared: byte for byte
  by default, or by a stated relation where Julia itself varies, such as the last digits of some
  float results. Julia's own test files are taken apart into small programs too, and 2,464 of them
  agree so far. The parser is checked against Julia's trees for 330 source files, with 2 known
  differences, each with its cause. Programs that use what Verne lacks must be refused, not answered
  (276 of them are kept as tests). [tests/conformance/](tests/conformance/README.md) describes them.
- **Differential testing:** for each of eleven parts (the three number libraries, Unicode, the
  parser, the AST, lowering, types, the interpreter, the command line and the core library),
  thousands of generated cases run through Verne and through Julia, and must agree. The small
  programs that sit between Verne's libraries and this comparison are being proved too; the first,
  for natural numbers, is proved to answer what the library's specification says.
- **What "the same as Julia" means** is written down ([ADR 0008](adr/0008-fidelity-contract/README.md)):
  one reference build of Julia 1.14, and for each kind of output whether it must match exactly,
  match under that build, or satisfy a relation.
- **What Verne takes from outside Rattle** is decided too ([ADR 0009](adr/0009-foreign-surface/README.md)):
  a ledger of Julia's foreign surface, Julia's own `Char` layout, and one crate for every Unicode table.
- **Lowering against Julia's lowerer:** a measurement pairs each statement Verne's lowering
  writes with what Julia's own lowerer (JuliaLowering) writes for the same program, and counts the
  statements that match exactly. It informs the work, and fails nothing.

### What runs today

Integers of every width (`Int8` to `UInt128`, with hex and binary literals, promotion between
widths and wrapping as Julia's), floats, booleans and symbols with their arithmetic and
comparisons; strings and characters as values, with interpolation (`"x is $x"`), `*`, `string`,
`repr`, `length`, indexing by byte as Julia does, iteration, and arithmetic on characters; tuples,
named tuples and ranges; variables with Julia's scope rules; `if`, `while` and `for`; functions with
typed parameters, default arguments, keyword arguments, `Vararg` parameters (`f(xs...)`) and
multiple dispatch, including `Union{…}`, `Tuple{…}`, `Type{T}` and `where` in signatures.
Functions are values: they can be passed as arguments, kept in a variable and called through it.
Anonymous functions (`x -> x + 1`) and functions defined inside functions run when they use no
variable from outside themselves.
`abstract type`, `struct` and `mutable struct`, parametric ones (`struct P{T}`) included, with typed
fields that `convert` what they are given, field access (`p.x`, `m.x = v`, `m.x += 1`), `const` and
`@atomic` fields, `fieldtype`, and `typeof`, `isa` and `<:` on values and types. `try`, `catch`,
`else` and `finally`, with `error` and Julia's own exceptions as values. Modules, with `using`,
`import` and `export`. Errors print as Julia prints them, down to a `MethodError`'s list of the
closest candidates, for Julia's own operators and types as well as the program's.

This program prints the same under Verne as under Julia 1.14:

```julia
function collatz(n)
    steps = 0
    while n != 1
        n = n % 2 == 0 ? n ÷ 2 : 3n + 1
        steps += 1
    end
    steps
end

area(r::Float64) = 3.14159 * r * r
area(w::Int, h::Int = w) = w * h

mutable struct Counter
    n::Int
end
tick!(c::Counter) = (c.n += 1; c)

twice(f, x) = f(f(x))
square(x) = x^2

kind(x::Tuple{DataType, Int}) = 1
kind(x) = 2

greet(name) = "héllo, $name"

println(collatz(27))           # 111
println(area(2.0))             # 12.56636
println(area(3, 4))            # 12
println(tick!(Counter(2.0)))   # Counter(3): the 2.0 is converted to an Int
println(twice(square, 3))      # 81: a function passed as a value
println(twice(x -> x + 1, 3))  # 5: an anonymous function
for op in (+, -, *, ^)
    println(op(2, 10))         # 12, -8, 20, 1024
end
println(2^64)                  # 0: Int arithmetic wraps, as in Julia
println(UInt8(200) + UInt8(100))   # 44: and UInt8 wraps at 8 bits
println(typeof(0x10), " ", typeof(Int32(1) + 1))   # UInt8 Int64
println(typeof((Int, 2)))      # Tuple{DataType, Int64}: a type inside a tuple has its kind
println(kind((Int, 2)))        # 1
s = greet("wörld")
println(s)                     # héllo, wörld
println(length(s), " ", ncodeunits(s))   # 12 14: characters, and bytes of UTF-8
println('a' + 1, " ", Char(955), " ", "ab" * "cd")   # b λ abcd
```

### What doesn't run yet

Arrays (`Vector`, matrices, `push!`), broadcasting (`f.(x)`), comprehensions, closures that use a
variable from outside, macros and quoted code as values, some forms of keyword arguments and of
`try`/`finally`, constructors that infer a parametric type from their arguments, `Float32` literals,
`^` on floats or with a literal negative power, much of the string library (`uppercase`, for one),
and loading Julia's own Base library. A program that uses them stops with "not supported by verne
yet", by design, rather than guessing at an answer.

### What's next

1. **What code is proved to do** ([#3687](https://github.com/crutcher/verne/issues/3687)): facts
   such as "never throws", proved for lowered code and carried from a function to its callers, as
   Julia's compiler tracks them, so that later compiler passes can rely on them. Julia's own effect
   annotations (`@assume_effects`) become claims Verne checks rather than trusts. This change to the
   foundations goes first, as the rework of the environment binding above did.
2. **The language, two lines of work at a time,** in the plan's order: modules, `include` and the
   first steps toward loading Julia's own Base source; the rest of parametric types and of
   signatures; and what keeps more of Julia's own tests from running, such as `using Dates`, rounding
   and parsing numbers.
3. **Later:** arrays, broadcasting and comprehensions, closures that capture variables, and macros.

### Milestones

Features:

| Milestone | State |
|---|---|
| M0 Foundations, M1 Lexer, M2 Parser, M3 Test matchers, M4 Expressions | done |
| M5 Lowering and control flow | nearly done (33 of 36 issues closed) |
| M6 Types | in progress (17 of 31) |
| M7 Functions and dispatch | in progress (14 of 23): keyword arguments run |
| M8 Heap and arrays | started (11 of 39): arrays are ahead |
| M9 Parametric types | in progress (47 of 94) |
| M10 Exceptions and text | in progress (22 of 46): `try`/`catch` runs |
| M11 Modules and the CLI | in progress (34 of 60) |
| M12 Metaprogramming | started (2 of 8) |

Tooling:

| Milestone | State |
|---|---|
| T1 Generative and differential testing | in progress (11 of 20) |
| T2 Proof engineering | in progress (56 of 73) |
| T3 Conformance and compliance | in progress (27 of 44): Julia's own tests as programs |
| T4 Performance | in progress (6 of 10): a benchmark library, first used on big-number arithmetic |
| T5 Project infrastructure | nearly done (33 of 40) |
| T6 TypeScript tooling | nearly done (30 of 31): the project's tools moved from Python |

The totals grow as work is planned in more detail, so a milestone's share can fall while it
advances.

The plan lives in [GitHub issues](https://github.com/crutcher/verne/issues) and
[milestones](https://github.com/crutcher/verne/milestones).

### Potential Julia bugs

Writing a specification for each part of Julia, and comparing Verne with Julia on generated cases,
turns up places where Julia itself looks wrong. Each one is an issue labelled
[`upstream-julia`](https://github.com/crutcher/verne/issues?q=label%3Aupstream-julia), with a small
program that shows it; most say which Julia versions have it. Where Verne behaves differently on
purpose, rather than copying the bug, [ADR 0001](adr/0001-fix-proven-julia-bugs/README.md) allows it
and a case in [variants/](variants/README.md) says why; the same index lists the fixes in the
maintainer's fork of Julia. Reporting them upstream is
[#245](https://github.com/crutcher/verne/issues/245). Open now, 306: the 57 below, by area, were filed
by 2026-12-25, and the label's list has the rest, filed since.

- **Subtyping (`<:`)**
  - [#540](https://github.com/crutcher/verne/issues/540): unsound on tuples of unions, accepting a
    value the union misses.
  - [#579](https://github.com/crutcher/verne/issues/579): `Tuple{Vararg{Int}}` isn't split by
    length, so a true `<:` is false.
  - [#598](https://github.com/crutcher/verne/issues/598): not transitive through `Type{T}`'s kind
    over tuples.
  - [#915](https://github.com/crutcher/verne/issues/915): misses a subtype when a variable leaves
    scope while a bound is met with it (new in 1.14).
  - [#926](https://github.com/crutcher/verne/issues/926): ignores a bound between type variables
    (`S<:T`), so dispatch calls a method whose `where` clause is false.
  - [#1137](https://github.com/crutcher/verne/issues/1137): can forget that a type variable used
    twice stands for one concrete type.
  - [#1139](https://github.com/crutcher/verne/issues/1139): writes down "a tuple of any length" as
    the type `Any`.
  - [#1141](https://github.com/crutcher/verne/issues/1141): compares some bounds by address, so two
    equal types get different answers.
  - [#1144](https://github.com/crutcher/verne/issues/1144): a failed branch of the search leaves a
    mark, so adding a member to a union can turn true into false.
  - [#1146](https://github.com/crutcher/verne/issues/1146): the answer depends on the order in which
    a `where` clause declares its variables.
  - [#1147](https://github.com/crutcher/verne/issues/1147): `Type{Int}` stops being under a union
    with `DataType` and `UnionAll` once the union has more than 32 members (1.14).
  - [#1149](https://github.com/crutcher/verne/issues/1149): writes outside its stack, and crashes,
    for a tuple of 32,768 unions.
  - [#1188](https://github.com/crutcher/verne/issues/1188): a type that appears in its own supertype
    overflows the stack, in `<:`, in `Union` and when a method is defined.
  - [#1198](https://github.com/crutcher/verne/issues/1198): `N{N{N{Int}}} <: A` is false though
    `N{T} <: A`, when each supertype names a larger `N` (1.14.0-rc1).
- **Methods and dispatch**
  - [#930](https://github.com/crutcher/verne/issues/930): `S1(v[1])`'s type depends on whether the
    call was compiled with inference (new in 1.14).
  - [#944](https://github.com/crutcher/verne/issues/944): a method called with a type can run with
    parameters that break its `where` clause (new in 1.14).
  - [#979](https://github.com/crutcher/verne/issues/979): a parameter bounded by `Type{...}` is
    reported outside its bound, and compiled code gives another answer.
  - [#1140](https://github.com/crutcher/verne/issues/1140): `Type{X}` counts as concrete, so
    `hasmethod` says yes to a call that throws.
  - [#1142](https://github.com/crutcher/verne/issues/1142): whether a method is found can depend on
    which of two equal types the session built first.
  - [#1143](https://github.com/crutcher/verne/issues/1143): a method is found for a union of three
    members, and not of four.
  - [#1145](https://github.com/crutcher/verne/issues/1145): two unions that differ only in their
    members' order aren't equal, and a method isn't found (since 1.13).
  - [#1150](https://github.com/crutcher/verne/issues/1150): calling a method whose `where` bounds
    nothing satisfies can crash with a segmentation fault.
  - [#1151](https://github.com/crutcher/verne/issues/1151): a parameter a call doesn't determine can
    keep the value from an earlier call.
  - [#1174](https://github.com/crutcher/verne/issues/1174): a redefined method keeps the old one's
    place in the method order, so calls turn ambiguous or the reverse (since 1.12).
  - [#2393](https://github.com/crutcher/verne/issues/2393): two types can each be more specific than
    the other, through a type variable bounded by `Union{}`
    ([case 0009](variants/0009-bottom-bound-specificity.md)).
- **Type definitions and globals**
  - [#971](https://github.com/crutcher/verne/issues/971): invalid definitions are accepted, such as
    `new(a; b=1)` dropping `b` (new in 1.14).
  - [#973](https://github.com/crutcher/verne/issues/973): a deleted global keeps its old value when
    declared again with another type.
  - [#974](https://github.com/crutcher/verne/issues/974): declaring the same `typegroup` again makes
    new types when they refer to each other (1.14).
  - [#3098](https://github.com/crutcher/verne/issues/3098): a name that a module imports and gets
    back from its submodule is lost without a warning (new in 1.14.0-rc2). Verne refuses such imports.
- **Lowering: loops, closures and scope**
  - [#936](https://github.com/crutcher/verne/issues/936): closures made in a loop no longer share a
    variable from outside it, and return old values (1.14).
  - [#937](https://github.com/crutcher/verne/issues/937): a labelled `break` that skips an
    assignment is ignored when a closure captures the variable (1.14).
  - [#939](https://github.com/crutcher/verne/issues/939): a macro that declares a global and assigns
    to it is rejected inside a function (1.14).
  - [#951](https://github.com/crutcher/verne/issues/951): code in the value of a labelled `break` is
    skipped by lowering (1.14).
  - [#961](https://github.com/crutcher/verne/issues/961): with the older lowerer, `continue` with a
    label fails in a macro (1.14).
  - [#968](https://github.com/crutcher/verne/issues/968): `continue` in a `while` loop's condition is
    rejected, though it means the loop around it (1.14).
  - [#970](https://github.com/crutcher/verne/issues/970): a top-level `catch` can't see what its
    `try` defined, and calls old methods (since 1.12).
  - [#972](https://github.com/crutcher/verne/issues/972): the last line number in a quoted loop is its
    first line (1.14).
- **Lexing and parsing**
  - [#47](https://github.com/crutcher/verne/issues/47): a `'` after a string starts a character,
    swallowing the rest of the file.
  - [#370](https://github.com/crutcher/verne/issues/370): a `'` after a suffixed adjoint does the
    same (1.14).
  - [#537](https://github.com/crutcher/verne/issues/537): a file starting with `)` or `]` fails with
    an `AssertionError`, not a `ParseError`. Verne reports the `ParseError`
    ([case 0007](variants/0007-closer-at-first-byte.md)).
  - [#1013](https://github.com/crutcher/verne/issues/1013): the operator `..` is no longer parsed
    like the others: `(.., 1)` is a `ParseError`, and `..x` is accepted (1.14).
- **Numbers**
  - [#189](https://github.com/crutcher/verne/issues/189): `parse(BigInt, …)` accepts a second sign
    and spaces that `parse(Int, …)` rejects. Verne's `BigInt::from_text` doesn't
    ([case 0008](variants/0008-bigint-second-sign.md)).
  - [#917](https://github.com/crutcher/verne/issues/917): `x^n` on `Float64` rounds wrongly for about
    a quarter of inputs on x86-64 (since 1.12).
  - [#1010](https://github.com/crutcher/verne/issues/1010): `fourthroot(::Float16)` and
    `sqrt(::ComplexF16)` are no longer correctly rounded (1.14).
  - [#1012](https://github.com/crutcher/verne/issues/1012): `cmp(π, NaN)` is 1 though
    `isless(π, NaN)` (1.14).
  - [#1477](https://github.com/crutcher/verne/issues/1477): `cmp(-0.0, 0//1)` is 0 though
    `isless(-0.0, 0//1)` is true.
- **Library and inference**
  - [#918](https://github.com/crutcher/verne/issues/918): broadcasting with a type infers the wrong
    element type: `S.(Int, [1,2])` throws (1.14).
  - [#1009](https://github.com/crutcher/verne/issues/1009): `Int.(Any[])` is a `Vector{Any}`, so
    `sum(Int.(v))` throws when `v` is empty (1.14).
  - [#1011](https://github.com/crutcher/verne/issues/1011): `last(Iterators.flatten(...))` throws
    when the inner collections can't be reversed (1.14).
  - [#1014](https://github.com/crutcher/verne/issues/1014): `sizeof`, `lastindex`, `isascii` and
    `Symbol` of an `AbstractString` are inferred as `Any` (1.14).
  - [#1476](https://github.com/crutcher/verne/issues/1476): `last` of `Iterators.filter` over a
    `BitSet` throws, and `last` of an empty `product` or `enumerate` returns a tuple.
  - [#1584](https://github.com/crutcher/verne/issues/1584): a design gap, not a bug: code can't ask
    whether a collection can be iterated backwards, which is behind #1011 and #1476.
  - [#1655](https://github.com/crutcher/verne/issues/1655): a compiled `try` doesn't catch a
    `StackOverflowError` from a call the compiler believes can't throw; the interpreter does.
- **Error messages**
  - [#773](https://github.com/crutcher/verne/issues/773): after a struct is redefined, a
    `MethodError` prints the old type with raw world ages, `@world(Point, 44544:44548)`.
  - [#775](https://github.com/crutcher/verne/issues/775): calling a type with no constructors says
    "no method is defined for this combination of argument types" as well.
  - [#776](https://github.com/crutcher/verne/issues/776): a default constructor's failed conversion
    names neither the struct nor the field.
  - [#916](https://github.com/crutcher/verne/issues/916): `convert`'s `MethodError` shows the
    internal `Core.TypeEgal{Float64}` where 1.13 said `Type{Float64}`.

### Potential Rattle bugs

Building Verne also turns up gaps in Rattle, the language and its prover. Rattle isn't changed from
here: each gap is written up as an issue labelled
[`upstream-rattle`](https://github.com/crutcher/verne/issues?q=label%3Aupstream-rattle), ready to
send to Rattle's authors, under [ADR 0006](adr/0006-rattle-policy/README.md). These are reports and
requests from one project's use, not confirmed bugs; Rattle's authors may well see some of them
differently. Some still need a small program that shows them. Open now, 48:

- **Limiting what code may do**
  - [#556](https://github.com/crutcher/verne/issues/556): no stderr counterpart to the stdout
    session, so a program can't claim what it writes to stderr.
  - [#959](https://github.com/crutcher/verne/issues/959): no bound that asks a generic's closure to
    be total.
  - [#960](https://github.com/crutcher/verne/issues/960): no crate-wide mark that a crate has no
    effects, beside `#![total]` and `#![never_panics]`.
  - [#1041](https://github.com/crutcher/verne/issues/1041): the clock's `Instant::try_now` has no
    contract, so a program can't claim its times are the clock's.
  - [#1207](https://github.com/crutcher/verne/issues/1207): no way to limit what a test body may do.
  - [#3745](https://github.com/crutcher/verne/issues/3745): a closure can't call a function that has
    `io` clauses.
  - [#3758](https://github.com/crutcher/verne/issues/3758): no way to run machine code that a
    program generates.
- **Contracts and macros**
  - [#716](https://github.com/crutcher/verne/issues/716): asks for one answer to a function's
    returns goal and its returns-clause state goal.
  - [#897](https://github.com/crutcher/verne/issues/897): a ghost import can't rename a constructor.
  - [#904](https://github.com/crutcher/verne/issues/904): notes on contracts and code shapes for
    specs written as state monads.
  - [#942](https://github.com/crutcher/verne/issues/942): a macro can't put a contract on a function
    around its caller's code.
  - [#3755](https://github.com/crutcher/verne/issues/3755): a constant that a spec names can hold at
    most 10,000 elements.
  - [#3739](https://github.com/crutcher/verne/issues/3739): a generic impl's trait laws can't be
    proved in `proofs/`.
  - [#3737](https://github.com/crutcher/verne/issues/3737): the derived `PartialEq` of a type that
    holds a `Vec` of itself can't be total.
  - [#3761](https://github.com/crutcher/verne/issues/3761): a test function's goals can't be
    answered in `proofs/`.
- **The prover's facts and tactics**
  - [#573](https://github.com/crutcher/verne/issues/573): a candidate, unconfirmed: a match arm that
    falls through may record no fact.
  - [#910](https://github.com/crutcher/verne/issues/910): the default tactic doesn't see through a
    lens's or an instance's projections.
  - [#911](https://github.com/crutcher/verne/issues/911): AnTT's `grind` hits its depth limit
    computing through a record of monad operations.
  - [#912](https://github.com/crutcher/verne/issues/912): in AnTT, a pattern abbreviation for a tuple
    can't head an elimination case.
  - [#913](https://github.com/crutcher/verne/issues/913): a catch-all match arm's fact is one case per
    remaining variant, so its answer repeats.
  - [#914](https://github.com/crutcher/verne/issues/914): generated fact names shift when an unrelated
    pattern changes.
  - [#2400](https://github.com/crutcher/verne/issues/2400): the default tactic spends its whole
    `grind_qf` budget before `grind` proves the goal.
  - [#3751](https://github.com/crutcher/verne/issues/3751): a data type can't hold a `List` of
    itself.
  - [#3748](https://github.com/crutcher/verne/issues/3748): a mutual pair is refused when the fuel
    falls in only one of the two.
  - [#3741](https://github.com/crutcher/verne/issues/3741): `grind` runs out of case splits or terms
    as a definition or a state grows.
  - [#3742](https://github.com/crutcher/verne/issues/3742): `grind` evaluates a recursion on a large
    numeral until it runs out.
  - [#3740](https://github.com/crutcher/verne/issues/3740): `grind_qf` meets its step limit on a bit
    pattern with large constants.
  - [#3743](https://github.com/crutcher/verne/issues/3743): `grind` can't conclude that a product is
    zero only when a factor is.
  - [#3752](https://github.com/crutcher/verne/issues/3752): `omega` doesn't know that `2 ^ 0 = 1`.
  - [#3757](https://github.com/crutcher/verne/issues/3757): the default tactic doesn't discharge the
    side conditions of a rule.
  - [#3746](https://github.com/crutcher/verne/issues/3746): the default tactic compares only short
    byte lists, and doesn't evaluate a spec over a table.
  - [#3747](https://github.com/crutcher/verne/issues/3747): slices of a `&mut [u64]` leave goals
    that the default tactic doesn't close.
- **Tools and libraries**
  - [#136](https://github.com/crutcher/verne/issues/136): asks Rattle to export its lemmas about
    number limbs.
  - [#552](https://github.com/crutcher/verne/issues/552): an `--only PREFIX` that matches nothing
    checks nothing, and doesn't say so.
  - [#2972](https://github.com/crutcher/verne/issues/2972): `rattle_binary` and `rattle_test` take
    no data files.
  - [#3763](https://github.com/crutcher/verne/issues/3763): a library that builds can still have a
    false contract, since some checks run only on a whole program.
  - [#3753](https://github.com/crutcher/verne/issues/3753): a run with `--only` doesn't check the
    crate's lemma modules.
  - [#3760](https://github.com/crutcher/verne/issues/3760): no target that checks only a crate's
    specs.
  - [#3754](https://github.com/crutcher/verne/issues/3754): the compiler has no parse-only mode.
  - [#3744](https://github.com/crutcher/verne/issues/3744): no `include_bytes!`, so files are
    written out as constant arrays.
  - [#3762](https://github.com/crutcher/verne/issues/3762): a `rattle_test`'s `size` doesn't
    lengthen the time limit of one test.
  - [#3736](https://github.com/crutcher/verne/issues/3736): two crates with the same name can't be
    linked into one program.
  - [#3735](https://github.com/crutcher/verne/issues/3735): `antt` alone can't check a module that
    imports Rattle's core library.
  - [#3756](https://github.com/crutcher/verne/issues/3756): no safe unwrap whose precondition the
    caller always has to prove.
  - [#3749](https://github.com/crutcher/verne/issues/3749): the model doesn't say which NaN an
    arithmetic operation gives.
  - [#3759](https://github.com/crutcher/verne/issues/3759): the proved casts between vectors of
    words and of floats aren't public.
  - [#3738](https://github.com/crutcher/verne/issues/3738): no lemma turns `extend_from_slice`'s
    contract into `++` for a `Vec` of tuples.
  - [#3750](https://github.com/crutcher/verne/issues/3750): asks AnTT to take the general lemmas
    about ℕ, gcd and bits that Verne proves.

### Where to start reading

- [docs/SPEC.md](docs/SPEC.md): what Verne is, how it is put together, and what is proved about each
  part.
- [docs/design/](docs/design): one note per subsystem, each a survey of what Julia does and the
  design that follows.
- Each crate's README says what it offers and how it is checked; [crates/README.md](crates/README.md)
  is the map.
- [variants/](variants/README.md): every place Verne deliberately fixes a Julia bug instead of
  copying it.
- [Documentation](#documentation), below, indexes the rest.

## Documentation

Every guide in the repository, grouped by what you come for. Each crate's own README is reached
from [crates/README.md](crates/README.md).

### Understanding the design

| Page | What it says |
|---|---|
| [docs/SPEC.md](docs/SPEC.md) | The goals, what "verified" means here, the architecture, and the claims each part makes |
| [docs/proved-programs](docs/proved-programs/README.md) | Small Julia programs, each proved right for every input, or proved wrong for one; for readers who know no proofs |
| [docs/PROOFS.md](docs/PROOFS.md) | SPEC.md's claims layer by layer, each with its status and what it rests on |
| [docs/design/types.md](docs/design/types.md) | Types without variables: Julia's subtyping, surveyed from its source, and the design |
| [docs/design/parametric.md](docs/design/parametric.md) | Parametric types and `where`: the survey and the plan for M9 |
| [docs/design/collections.md](docs/design/collections.md) | `Pair`, `NamedTuple`, `Dict`, `Set`, `IdDict` and hashing: which output depends on hash values, and the layers for M9 |
| [docs/design/arrays.md](docs/design/arrays.md) | Arrays for M8: `Vector`, `Memory`, the iteration and indexing protocols and comprehensions, surveyed from Julia 1.14, and the layers |
| [docs/design/dispatch.md](docs/design/dispatch.md) | How Julia orders methods by specificity, picks one, and reports a call it can't resolve |
| [docs/design/keywords.md](docs/design/keywords.md) | Keyword methods: the body method, plain methods and keyword sorters rc1 lowers a definition to, and the layers for #1851 |
| [docs/design/world-age.md](docs/design/world-age.md) | Which methods and globals a call can see, as definitions change |
| [docs/design/effects-interprocedural.md](docs/design/effects-interprocedural.md) | Effect marks through calls: the options for the soundness statement, how Julia invalidates, and the recommendation for E4 (#3914) |
| [docs/design/modules.md](docs/design/modules.md) | Modules, bindings, `using`/`import`, `const` and `include`: Julia 1.14 surveyed, and the layers for M11 |
| [docs/design/machine.md](docs/design/machine.md) | How a call runs: the waiting callers as data, and the two interpreters proved to agree |
| [docs/design/phase-reification.md](docs/design/phase-reification.md) | ADR 0013's phases and passes as types, one driver, options keyed by phase and pass, analyses run on demand, and what that means for tail calls (a design, #4054) |
| [docs/design/exceptions.md](docs/design/exceptions.md) | `try`, `catch`, `else` and `finally`: what Julia lowers them to, what a throw does, and what is never caught |
| [docs/design/numbers.md](docs/design/numbers.md) | Numbers of any size: every user surveyed, and the libraries' design |
| [docs/design/speed.md](docs/design/speed.md) | How fast `verne` is, where its time goes, and how to measure both again |
| [docs/design/testing.md](docs/design/testing.md) | The testing libraries: their users and the parts they share |
| [docs/design/generators.md](docs/design/generators.md) | The program generators as syntax trees and templates, not strings |
| [docs/design/fidelity.md](docs/design/fidelity.md) | What "the same as Julia" means: the reference profile, the classes of output, numerics and version as data |
| [docs/rules/](docs/rules/README.md) | The rulebook of Julia: what 1.14 does where a reader of its manual could guess wrong, each rule with a program and how far you can rely on it |
| [docs/design/text.md](docs/design/text.md) | Strings, `show` and `print` as generic functions, and IO values: the survey and the plan for M10's text |
| [docs/design/proofs-about-programs.md](docs/design/proofs-about-programs.md) | A first claim from a program's bytes to the binary, proved; the Jules and Juliette calculi against Verne; first theorems for proofs about programs |
| [docs/design/base-inventory.md](docs/design/base-inventory.md) | How far each file of Julia 1.14's `base/` gets through Verne, and the gaps that stop the most |
| [docs/design/stdlib-inventory.md](docs/design/stdlib-inventory.md) | The same for each package of Julia 1.14's `stdlib/`, in-tree and pinned |
| [docs/design/conformance-corpus.md](docs/design/conformance-corpus.md) | The conformance corpus as a design (#4010): units, the ladder (parse, lower, load, tests), the fan-out map that ranks blockers, and its incremental rebuild |
| [adr/](adr/README.md) | The decisions that shape how Verne is built, one folder each |
| [variants/](variants/README.md) | Where Verne fixes a Julia bug instead of copying it, and the fixes in the fork of Julia |
| [docs/frontier/](docs/frontier/README.md) | The research frontier: the RFCs, their reviews and the research behind them, kept as the record the design pages cite |

### The specifications and how they are checked

| Page | What it says |
|---|---|
| [docs/SPEC.md](docs/SPEC.md#claims-by-part) | Each part's claims; a crate's `specs/` folder holds the definitions its contracts name |
| [docs/CRATES.md](docs/CRATES.md) | What every crate's README and tests must have, and the stricter standard for foundation libraries |
| [tests/conformance/](tests/conformance/README.md) | Verne against the reference Julia: the lexer's, parser's and runs' expectations, folder by folder, and the checks and tools that read them |
| [tests/](tests/README.md) | Everything else that checks Verne from outside its crates: the differential tests' drivers and regressions, the mutant records, the type-hash runs |
| [tests/refusals/](tests/refusals/README.md) | The refusal codes: each site where Verne refuses a program, and the issue that would lift it |
| [docs/julia-versions.md](docs/julia-versions.md) | The ledger of differences between Julia versions that Verne's expectations meet |

### Contributing

| Page | What it says |
|---|---|
| [AGENTS.md](AGENTS.md) | Where to begin before writing code: the layout, the loop, and the rules every layer meets |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How a change gets from an idea to `main` |
| [STYLE.md](STYLE.md) | How code, proofs, tests, tools and prose are written |
| [docs/PITFALLS.md](docs/PITFALLS.md) | Mistakes that have cost a rewrite or a build cycle, grouped by where they bite |
| [strategies/](strategies/README.md) | Which proof move to make, given what a proof attempt reports |
| [crates/README.md](crates/README.md) | Every crate, by group; look here before writing a utility |

### The process

| Page | What it says |
|---|---|
| [FLOW.md](FLOW.md) | Who does what, how work moves to `main`, and what each pull request label means |
| [docs/PLANNING.md](docs/PLANNING.md) | Where the plan lives (GitHub issues and a project board) and how it is kept |
| [docs/META_CYCLE.md](docs/META_CYCLE.md) | What is done each time something happens, and what is done every so often |
| [docs/AGENT_START.md](docs/AGENT_START.md) | For an agent arriving cold, on any machine: claim, build and hand off one item |
| [roles/](roles/README.md) | The roles an agent can be given (coordinator, merge queue, feature worker), and where each standing role is claimed (#4467) |

### Tooling

| Page | What it says |
|---|---|
| [docs/TOOLCHAIN.md](docs/TOOLCHAIN.md) | Building the Rattle compiler from source, and the pinned version |
| [docs/RESEARCH_WATCH.md](docs/RESEARCH_WATCH.md) | Outside work to search and re-check (Rattle ecosystem, Wasm, pre-built toolchains, Julia), with the issue each feeds |
| [docs/julia-bump.md](docs/julia-bump.md) | The playbook for moving Verne to another reference Julia |
| [docs/PACKAGING.md](docs/PACKAGING.md) | How the crates become packages other Rattle projects can depend on |
| [tests/bench/](tests/bench/README.md) | Programs to time under `verne` and Julia |
| [tools/README.md](tools/README.md) | The programs that build, check and track Verne, and when to reach for each |
| [tools/typescript/README.md](tools/typescript/README.md) | The TypeScript tools, run by Bun, where the Python tools are moving |

## Building and running

To build Verne you need the Rattle compiler, built from source: [docs/TOOLCHAIN.md](docs/TOOLCHAIN.md).
Then `bazel build //crates/verne/cli/verne` builds the binary,
`bazel-bin/crates/verne/cli/verne/verne FILE.jl` runs a program, and `tools/shell/presubmit.sh` runs
every check. Julia's pinned source (`base/`, `stdlib/`) is fetched by Bazel as `@julia_src`, and
`//crates/verne/cli/verne:verne_lib` is the binary with the stdlib in its runfiles
([bazel/julia/README.md](bazel/julia/README.md)).
