# Verne: specification

Verne is a new implementation of the core of the Julia language, written in
[Rattle](https://github.com/anthropics/rattle) and verified as it is built. This page says what
Verne is, how it is put together, and what is proved about each part.

## Goals

- **A core Julia interpreter.** Verne reads Julia source and runs it: a parser, lowering to an
  intermediate representation (IR), a type system with subtyping, multiple dispatch, an interpreter
  with a garbage-collected heap, and a core slice of `Base`.
- **Verified as it is built.** Each layer lands with a specification and proofs. A layer is not done
  while any of its proofs is skipped.
- **Observably the same as Julia.** For programs in the supported subset, Verne's output is one that
  the reference Julia could print. Julia doesn't print one thing: a float `sum` depends on the vector
  width it was compiled for, a `muladd` is fused or not as the optimiser chooses, and some names and
  hashes depend on the process. So the claim is a refinement, checked against one reference profile:
  the official Julia 1.14 build for 64-bit Linux on x86-64 with FMA (`tools/reference_julia`:
  1.14.0-rc2 until 1.14.0 is out, #366, #3099), run as `julia -O1 --startup-file=no`. Each observable is
  compared by its class: exactly, exactly given that profile, up to a named normalisation (such as
  world numbers or file paths), not at all where Julia allows many outputs, or refused as not
  supported. [ADR 0008](../adr/0008-fidelity-contract/README.md) decides it, and
  [design/fidelity.md](design/fidelity.md) gives the classes and rules.
- **Portable.** Verne runs wherever Rattle can compile to. So it has no foreign library that can't
  be replaced: `BigInt` and `BigFloat` are Rattle crates, not GMP and MPFR. A foreign library is
  allowed only behind an interface that a Rattle version also fills. Base's foreign calls (`ccall`,
  `cglobal`) run through eval's environment binding: each entry it binds has a contract, an entry it
  doesn't bind is refused by name, and no host library is loaded. A host, a test harness, a Wasm build
  or an embedder supplies its own binding ([ADR 0010](../adr/0010-foreign-call-environment/README.md)).

## Horizon goals

These shape the design now, though no milestone delivers them yet.

- **Julia's own libraries.** Load or port the upstream `Base` and core library sources, and test
  compliance over that surface. Until then, Verne has its own smaller prelude.
- **Room for a JIT.** Verne interprets. Its syntax tree and IR follow Julia's (the green tree, then
  lowered and SSA code, as Julia's `CodeInfo` and `IRCode` are), so that a compiler can later start
  from the same forms that Julia's own does.
- **Proofs about Julia programs (stretch).** Carry proofs through the tree and the IR to claims
  about subsets of Julia programs. This may not be possible. Related work: Belyakova, Chung, Tate
  and Vitek, *Decidable Subtyping of Existential Types for Julia* (PLDI 2024). It restricts types
  so that subtyping is decidable, and so bears on the subtyping claims below.

## Not goals, for now

- Native code generation. Verne interprets (but see Horizon goals).
- Tasks and threads (foreign calls that ask about them get one thread's answers), precompilation, and the
  package manager.
- Speed that competes with Julia's compiled code.

Each of these can become a later milestone. None is assumed by the design below.

## What "verified" means here

Julia has no formal semantics, so nothing can prove that Verne "is Julia". The claims are of two
kinds, and every part of Verne says which it has.

- **Proved.** A property stated in AnTT in a crate's `specs/` folder and proved in its `proofs/`
  folder. The build fails unless the proof checks. To trust it, a reader reads the contract and the
  spec, and not the code.
- **Tested.** Agreement with reference Julia, checked by running the same programs through both and
  comparing output (see [Conformance](#conformance)). This is how the specs themselves are held to
  Julia's behaviour.

So the specs are Verne's definition of Julia's semantics, the proofs tie the code to the specs, and
the conformance tests tie the specs to Julia. A wrong spec is a bug that the proofs cannot find.

Where Julia itself is proven wrong, Verne may do the correct thing instead, as
[ADR 0001](../adr/0001-fix-proven-julia-bugs/README.md) allows. Each such difference is a case in
[variants/](../variants/README.md).

Where a library implements an external standard (IEEE 754, Unicode, PCRE2, ISO 8601, MPFR and the
others #3493 lists), the spec is a model of the standard, built from its text and cited by section,
not induced from what Julia does. Julia's library and its bindings are implementations of that model,
and each of their divergences is recorded and classed; Verne still reproduces them unless ADR 0001
applies ([ADR 0012](../adr/0012-external-specs-modeled-directly/README.md)).

Every Rattle proof also rests on Rattle's own trusted base, which its
[threat model](https://github.com/anthropics/rattle/blob/main/rattle/docs/THREAT_MODEL.md) lists.
Rattle is a research preview and is not security audited. A verified program can still abort when it
runs out of stack or heap.

### Rules for every layer

- The crate builds with `bazel build`, with all proofs checked.
- No `proved = False`, `unproved` module, or `axioms` in a crate's rule, unless the layer's issue
  says so and says why. Development binaries with `proved = False` are allowed beside the proved
  target, for running and timing.
- A contract is never weakened to make a proof pass. If a claim can't be proved, the issue records
  which goal is open and why.
- Code that handles Julia input never panics: every library is `#![total]` and `#![never_panics]`
  ([ADR 0004](../adr/0004-strongest-marks/README.md)). Every Julia error is a value.

## Architecture

```
source bytes
   │  lex            crates/verne/lexer
   ▼
tokens
   │  parse          crates/verne/syntax
   ▼
syntax tree (green, lossless)
   │  to_expr        crates/verne/ast
   ▼
Expr (AST)
   │  lower          crates/verne/lower
   ▼
IR (per method: slots, statements, jumps)    crates/verne/ir
   │  evaluate       crates/verne/eval ── types (crates/verne/types) ── heap (crates/heap)
   ▼
values, output, errors
```

| Crate | Contents |
|---|---|
| `crates/verne/lexer` | Bytes, UTF-8 and Unicode classes, tokens and the lexer |
| `crates/verne/syntax` | The syntax tree and the parser, over `crates/verne/lexer`'s tokens |
| `crates/verne/syntax_treeform` | The parser's tree as JuliaSyntax's `SyntaxNode` shows it, in the `.tree` form |
| `crates/verne/ast` | Julia's `Expr` from the syntax tree, as JuliaSyntax builds it |
| `crates/math/nat`, `crates/math/bigint`, `crates/math/bigfloat` | Numbers of any size: naturals, Julia's `BigInt` and `BigFloat` |
| `crates/verne/types` | Julia's types, the subtype relation and type intersection as dispatch needs it |
| `crates/heap` | The object store, value layout and the garbage collector |
| `crates/verne/ir` | The IR, Julia's untyped lowered `CodeInfo`, and its well-formedness |
| `crates/verne/xir` | The compiler stage's IR: `ir`'s `CodeInfo` and statement kinds of its own (RFC 13) |
| `crates/verne/lower` | Scope resolution and lowering from the AST to IR |
| `crates/verne/dispatch` | Method tables, and the entry a call runs (#640) |
| `crates/verne/eval` | The interpreter; calls through `dispatch` (#641) |
| `crates/verne/semantics` | A run's semantics, set per target: Verne's own resource limits (RFC 12), the evaluator, tail calls and the platform whose binding answers foreign calls |
| `crates/verne/platform` | The reference platform's foreign-call binding, answering `ccall`s as Julia does on Linux x86-64 (ADR 0010) |
| `crates/verne/base` | Builtin functions, and the prelude written in Julia |
| `crates/verne/cli` | The `verne` executable: run a file, or a REPL |
| `tests/conformance` | Julia programs with the output that reference Julia gives |

A crate keeps code in `src/`, specifications in `specs/`, proofs in `proofs/`, and lemmas for other
crates in `lemmas/`. Crates stay near a thousand lines, since a build reproves the whole of an
edited crate.

## Claims, by part

[`PROOFS.md`](PROOFS.md) is the ledger of these claims: each layer's status, and the crate claims it
rests on (#369).

### Lexer

The spec is a function `lex : List Byte → List Token` in AnTT, written for clarity.

- `tokenize(src)` returns exactly `specs.lex src`.
- Lossless: the texts of the tokens, joined, are the source. Whitespace, comments and invalid bytes
  are tokens too.
- Total: it ends without panicking on every byte string, including invalid UTF-8.

### Parser

The spec is a reference parser in AnTT over the token list (`specs/Parse.antt`), which follows
JuliaSyntax's recursive descent (`julia/parser.jl`) function by function, over a model of its
`ParseStream` (`specs/Stream.antt`), followed by its `validate_tokens` (`specs/Validate.antt`). Its
result is JuliaSyntax's lossless green tree, kept flat in postorder (`specs/Tree.antt`): every byte
of the source is in exactly one leaf, and the tree holds kinds, flags and spans but no values.
Reading literals' values is a later layer (#69, #70). `tools/typescript/src/spec_parse.ts` checks the spec against
Julia on the parse corpus and on random texts.

- `parse_all(depth, src, tokens)` returns a state whose model is exactly
  `specs.parse_all depth src tokens`: the same tree and the same diagnostics, for tokens that cover
  no more of the source than there is, as the lexer's do. `validate_tokens` follows it as its own
  step (#92).
- Lossless: the tree is well formed over the source (`well_formed`), and its leaves follow the
  tokens in order, so the source is the concatenation of the leaves' bytes.
- Total on every token list. `depth` bounds nesting: each call of one parse function by another
  takes one, while a loop's iterations don't. Past it, the parser stops there with the diagnostic
  "expression is nested too deeply for the parser", and not with a stack overflow. Julia has no such
  limit, so this is a stated difference for sources nested deeper than it.

### Lowering

Julia defines much of its semantics by lowering, and Verne does the same: the meaning of a program
is the meaning of its IR. So lowering is part of the definition. Two theorems check parts of it
against semantics of their own; the rest of its claims are structural, or checked against Julia.
[`lower`'s README](../crates/verne/lower/README.md) has the detail.

- `lower(tree)` returns exactly `specs.lower tree`, and scope resolution exactly `specs.resolve`, a
  statement of Julia's scope rules. Total.
- **`lower-refines`** (`lower/proofs/Refine.antt`): a top-level statement, after desugaring and scope
  resolution, lowered, renumbered, embedded as `XCode` and run by `eval_ir` from a fresh frame, does what
  `reval`, an evaluator of the resolved tree, does from the state with every local undefined (`Refines`). Its
  premises: the resolved tree is in `Supp`, and the code's statements, labels and slots are fewer
  than `lw.top`. So it proves the linearizing step, not desugaring or scope resolution. `Supp` leaves
  out the six definition forms (`function f end`, a type, a struct, `new`, a method, a closure), since
  `reval` has no methods, and a call reaches only Base's and Core's builtins (`Callable`). In a
  program, that is the statements before its first definition.
- **`program-lowers`** (`lower/proofs/Front.antt`): an M4 program, each top-level statement in M4
  within `lower-refines`' bounds (`StmtOk`), lowered and run statement by statement (`run_program`),
  ends as the tree evaluator `eval` runs the source, with the same trace of events, unless `eval`
  runs out of nesting.
- **What neither covers:** a program from its first definition on (methods, closures, types and
  structs, and calls of a program's own functions), and desugaring and scope resolution as
  semantics. These are checked against Julia 1.14, not proved: the difftests (`difftest.ts lower`)
  and the conformance programs. #975 tracks the theorems that would cover definitions.
- **Parity with Julia's lowering** (#368; the maintainer, 2026-12-20): behaviour is the requirement,
  and statement-level parity with Julia 1.14's lowered code is the direction. `ir_parity.ts` measures
  it, informatively, until a milestone's forms reach parity and their difftest becomes required. A
  later pass is a rewrite proved to preserve `eval_ir`'s trace (#367), so parity constrains only
  what lowering emits. The differences kept on purpose, and the gaps still open, are listed in
  [`lower`'s README](../crates/verne/lower/README.md#parity-with-julias-lowered-code-368).
- **Well-formed IR** (`ir::well_formed`, #102): #1984 proves that a definition's types, a supertype,
  and `new`'s fields are arguments in `ir`'s sense (`lower/proofs/Args.antt`). The rest, every
  SSA value defined before it is used and every label in range, is checked by tests
  (`lowering_m5_gives_well_formed_code`, over generated programs and definitions), not proved. Until
  #1984 the ledger claimed all of it under `lower`'s proof, which proves only equality with the spec.

### Types and subtyping

[`design/types.md`](design/types.md) surveys what Julia 1.14 does on Stage A, and where its `<:` departs
from set semantics (#540, #541).

It is built in two stages. Stage A covers `Any`, `Union{}`, nominal abstract and concrete types with
their declared supertypes, tuples (with a trailing `Vararg`), and finite unions. Its spec is a
declarative subtype relation, set inclusion, given as inference rules in AnTT. Stage B adds parametric
types, type variables with bounds and `UnionAll`. With type variables, `<:` is a search, so Stage B's
spec is an algorithm: `sub_env`, Julia 1.14.0-rc1's search from `subtype.c` without its shortcuts,
returning a `Verdict` (yes with the static parameters, no, or gave up). This was decided on RFC 05
(#947); [`design/parametric.md`](design/parametric.md) is its survey and plan, after Zappa Nardelli et
al., *Julia Subtyping: A Rational Reconstruction* (OOPSLA 2018), and Belyakova et al., *Decidable
Subtyping of Existential Types for Julia* (PLDI 2024).

- Stage A: `is_subtype(a, b)` is true exactly when the relation holds (sound and complete). The
  relation is proved reflexive and transitive. Closed applied types (`P{Int}`) are declarations made
  on demand, so Stage A's spec covers them unchanged.
- Stage B:
  - `sub_env` ends: its fuel counts calls.
  - It is conservative: on closed types, it is Stage A's `is_subtype`.
  - A yes is certified: a proved checker confirms it against the relation's set meaning.
  - It is complete on the dispatch fragment (a concrete left side): there it ends with yes or no, and
    a yes carries the least static parameters. Completeness on a wider fragment, PLDI 2024's
    stratified one, comes later, and is stated when it is proved.
  - Where the reference is wrong, Verne copies, fixes or refuses its answer, by the cause, with an ADR
    0001 case for each fix.
  - Reflexivity and transitivity are tested, not promised: 1.14's `<:` has neither in general.
- Total.

### Dispatch

[`design/world-age.md`](design/world-age.md) records how Julia 1.14 decides which methods and bindings a
call can see (world age), and M7's model of it (#351).

World age is the binding store's version (ADR 0010 case 0001), and its laws are laws of the store,
each a proved lemma in eval's `lemmas/WorldAge.antt` (#2880; ledger rows `eval.world-age-laws`,
`eval.world-age-run`):

- Versions only grow: a definition's `append` moves the version one on, and the store's other writers
  keep it.
- The past is fixed: after a definition, no dispatch and no binding read at a version at or below the
  old newest changes.
- Dispatch at a version depends only on the entries whose range covers it.
- At the end of every run, no range's first version is after the store's version, a frame's version
  handle is at most the store's, and the later of two type-equal signatures wins.
- A plain global's value has no version: a read gives the one cell at every version.

[`design/dispatch.md`](design/dispatch.md) records how it orders methods by specificity and picks
one, and M7's model of it (#637).

The spec says which method a call selects: the applicable method that is more specific than every
other applicable one. Julia's specificity isn't transitive, so the claims don't assume that it is.

- If `dispatch` returns a method, that method is applicable to the argument types, and is more
  specific than every other applicable method.
- If it reports no method, none is applicable. If it reports an ambiguity, some method is
  applicable, and none of them is more specific than every other.
- With `where` signatures (#1234), it may give up instead: when whether a method applies, or which
  of two applicable ones is more specific, can't be decided. It never returns a wrong method. A
  table without `where` signatures never gives up.
- A method cache, when added, returns what the uncached search returns.

### Heap and garbage collection

Values live in an object store that the interpreter owns, and refer to each other by handle. The
model of the store is a finite map from handles to objects.

- Every handle that is reachable from the roots names a live object whose layout matches its type.
- Reads and writes act on the model as map lookup and update.
- A collection leaves the model unchanged on everything reachable from the roots.

### Interpreter

The spec is a definitional interpreter in AnTT over IR and the heap model, with a step budget
(fuel), so that it is a total function.

- Refinement: if `run` returns an outcome (a value or a thrown exception) with an output trace, then
  for some fuel `specs.eval` returns the same outcome and trace.
- `run` never panics. Julia errors, including `StackOverflowError` at a stated depth limit, are
  outcomes.
- Builtins (integer and float arithmetic, comparisons, conversions) each have a contract that gives
  their result as a mathematical function. `Int64` arithmetic wraps, integer division by zero
  throws `DivideError`, and `Float64` follows IEEE 754 with NaN allowed.

### Command line

The driver that reads files and writes output is proved memory safe and free of panics. Its
functional claim is that it prints the output trace that `run` gives: each write and each log record to
its stream, in the order they happened, as Julia does into a pipe. (Into a file, Julia buffers stdout, so
its streams mix differently there; Verne's don't.) That is proved up to a pure
pseudo-main (`cli::session`, every effect as data, given a few at a time as the program runs), which a
thin `main` performs, accepted by inspection and checked byte for byte ([ADR 0002](../adr/0002-prove-to-a-proxy-at-the-boundary/README.md)).

## How Rattle shapes the design

- **No unwinding.** A Rattle panic aborts the process, so Julia exceptions are ordinary values: each
  evaluation step returns either a value or a thrown exception, and `try` inspects it.
- **Ownership, not a collector.** Rattle has no garbage collector and values have one owner. Julia's
  object graph is therefore a store indexed by handles, with a collector written in Verne.
- **Raw pointers are costly to prove.** The store uses indices and the library's slot types before
  any raw pointer. A faster layout can come later behind the same model.
- **Stack overflow is outside every theorem.** Recursion over input (the parser, the evaluator)
  carries an explicit depth bound.
- **Plain first, fast later.** Each part starts as a plain version that follows its spec function
  by function. A faster version takes the same contract text.
- **Operators are obligations.** `+`, indexing and `as` need proofs and are unchecked at run time,
  which is why Julia's wrapping arithmetic uses the `wrapping_` methods.

## Language coverage

| Milestone | Julia features |
|---|---|
| M0 Foundations | None. Toolchain, build, conformance harness. |
| M1 Lexer | All tokens of Julia source, ASCII identifiers first and Unicode after |
| M2 Parser | Expressions, statements, definitions, as JuliaSyntax's green tree |
| M3 Test matchers | None. A matcher library for Rattle tests (`crates/rattle/expect`), and the lexer's and parser's tests rewritten with it |
| M4 Expressions | `Int64`, `Float64`, `Bool`, `Nothing`, arithmetic, comparison, `println` of these |
| M5 Lowering and control flow | Variables, scopes, `if`, `while`, `for` over ranges, `&&`, short functions, `let`, `begin` |
| M6 Types | `abstract type`, `struct`, `mutable struct`, tuples, unions, `isa`, `<:`, `typeof` |
| M7 Functions and dispatch | Generic functions, methods, multiple dispatch, closures, varargs, keyword arguments |
| M8 Heap and arrays | The collector, `Vector`, `String`, `Symbol`, `Char`, indexing, iteration protocol |
| M9 Parametric types | `struct P{T}`, `where`, `UnionAll`, parametric methods, `Vector{T}`, `Dict{K,V}` |
| M10 Exceptions and text | `try`, `catch`, `finally`, `throw`, `error`, string interpolation, `show` and `print` |
| M11 Modules and the CLI | `module`, `import`, `using`, `const`, `global`, the prelude in Julia, a REPL |
| M12 Metaprogramming | `quote`, `Expr`, `eval`, `macro`, hygiene, printing an `Expr` as source |

Each milestone is one stack of pull requests. Its issues say what is proved and what is tested.

## Conformance

`tests/conformance` holds small Julia programs, each with the standard output and exit status that
the reference Julia gives. A test passes when Verne gives the same, compared as the program's class
says ([design/fidelity.md](design/fidelity.md#comparing-output)). The expected output is checked in, so
the tests need no Julia. A script regenerates it from a Julia install.

Programs outside the supported subset must fail with a clear "not supported" error, and never with
different behaviour.

## Toolchain

Verne builds with Bazel against a Rattle checkout at a pinned commit. See
[TOOLCHAIN.md](TOOLCHAIN.md).
