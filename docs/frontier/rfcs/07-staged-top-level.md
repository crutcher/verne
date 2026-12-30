# RFC 07: Which definitions each step of a file sees

> **Adopted by the maintainer on 2026-12-27.** Third version, against `main` at `e287c9f27`. It replaces [the first][v1]
> and [the second][v2]. Tracking issue: #948.

*Julia means 1.14.0-rc2; the examples give the same on rc1. **Proved**: accepted by AnTT, without holes, about our
model. **Ran**: compared with Julia. **Read**: from source. A **world** is a point in the history of
definitions. It determines which methods and bindings are visible. An ordinary mutable global's
value lives in one cell across worlds.*

## What this decides

In Julia a file runs statement by statement. Each is expanded (its macros run), lowered and run, and expanding and running can
define things. This RFC says in which world a macro runs, and when a later line sees what an included file defined:
[seven decisions](#decisions).

How a name is looked up and a file loaded is in [names][names] and [loading][loading].
[#3087][joined] joined them in the research definition.
Loading left its rules 1 and 8 without a verdict; decisions 1 and 3 give it.

## In which world a macro runs

```julia
module M
const K = 1
macro change(); Core.eval(__module__, :(const K = 2)); esc(Expr(:toplevel)); end
macro pick(); K; end
@change
println(@pick(), " ", K)
end
```

`@change` redefines `K` while it expands, and returns no code. What the next line prints depends on where both are:

| The last two lines | 1.14.0-rc2 | 1.12.6, 1.13.5 |
|---|---|---|
| in the module's body | `1 2` | `2 2` |
| in a file that the module includes | `2 2` | `2 2` |
| together in one `begin … end` | `1 2` | `2 2` |

**Why:** 1.14 lowers through an iterator. [It saves the world once, when it is asked for the next piece of
work][eval], and expands in that world until it can hand back a thunk, a value, or the start or end of a module. An
empty `toplevel` is none of these, so in the first row the next macro still runs in the old world.

So a unit, a block and a file differ:

- **A unit of work,** once handed back, ends the saved world. The next starts in the newest.
- **A block** is one unit. All its macros run before its first line does, so even a macro at its end acts before the
  first `println`. The exception is a `toplevel` that one of them returns: its parts are expanded one by one, when the
  block reaches them.
- **A file** is parsed whole, and then each of its top-level expressions is an evaluation of its own.

The code that comes out runs in the newest world. That is why the second number is always `2`.

**The first row is a bug of 1.14** (#3060). [The manual][manual] says that the start of every top-level statement
raises the world. 1.12 and 1.13 do that, and so does rc2 with its older lowerer. The third row is another matter: a
block is one statement, and the manual doesn't rule out one world for all its macros.

## When a later line sees what a file defined

```julia
# v2.jl holds:  const c = 2
const c = 1
const inc = include
begin
    inc("v2.jl")
    println(c)          # 1; with include("v2.jl") in its place: 2
end
```

Two things are decided apart (#3063):

- **What is read, and into which module: dispatch.** `include` is an ordinary name, and a program's own `include`
  may read nothing.
- **Whether the caller moves on to the newest definitions afterwards: the spelling.** For a plain call that is written
  `include(…)` in top-level code, [the lowerer adds that step][lower], even if nothing was read. After `inc(…)`,
  `Base.include(…)`, `include(args...)` or a function that includes, the rest of the statement stays in its world.

The step doesn't expand the block again: a macro in the next line has already run. Neither the spelling nor the method
predicts the output alone (proved), so a loader needs both.

## How far this is checked

- **The model** follows where a macro comes from, and one constant, through nested top levels, blocks, macros with
  effects, and includes by name, by alias and through a user's method.
- **300 of 300 traces match 1.14.0-rc2.** The programs were drawn by a generator, and all predictions were saved before
  the first run. Five programs written by hand, without the generator, match too:
  both spellings, the module and the file, a user's `include`, and a macro late in a block.
- **The corrected rule** (decision 1) changes 246 of the 300 traces, which were drawn to hit such cases. If every macro
  also runs in the newest world, the model gives the trace of rc2's older lowerer for all 152 programs without a macro
  that acts inside a block. So between statements the corrected rule is the old one.

**What it isn't.** The laws are about the model. The model is *told* where each name leads.
The [joined lookup][joined] is separate. One author wrote the model and the generator.
Not covered: callbacks (`include(f, path)`), computed macro names, hygiene, the text of errors, `@generated`,
and how `Base` itself starts.

## What `main` has

- **Modules and imports** follow [modules.md][modules]. [world-age.md][world] describes the step
  after `include`. Explicit `Core.@latestworld` works at top level (#3711). The implicit step inside
  a statement is still part of #2355.
- **The top level is staged.** [`run_one`][runone] handles a marker or lowers and runs a statement in
  the process left by the earlier ones. General `macro` definitions wait for #1448.
- **[The loader goes by spelling][here].** With loading enabled, a whole statement `include("path")`
  outside a `baremodule` asks for the file between statements (#2355). An alias or a call inside
  a block takes the ordinary call path. A user's method can run there, but the loader doesn't.
  Even a shadowed name can request a file at the top level (#3029):

  ```julia
  const include = path -> println("mine: ", path)
  include("v2.jl")      # Julia prints  mine: v2.jl
  ```

  Verne read the file on a build of 27 December. [The fix][fix] is built off `main` and waits for #3379.
- **Annotation macros go by their spelling as well** (#3030), and a macro that fails in a method that nobody calls goes
  unnoticed (#3064).
- **A fresh global** moves the frame to the newest world [at the store][store]. An unvalued global
  can now be represented (#3732) and a store to one typed `Any` leaves it assigned (#3733).
  [#3538, layer 3][layers] declares the global and advances the frame before the whole right side.
  [Layer 4][place] puts those steps where rc2 does. In `x = (g(); f())` they come after `g()`
  and before `f()`. Both layers precede the close of #3379. The [renaming rule][rename] (#3540)
  preserves where worlds advance and their order. The sizes of the jumps can differ. Rename raw
  world answers with them. [Today the evaluator][raw] returns its own version as a `UInt64` for
  `Base.get_world_counter()`. A comparison of worlds preserves order under renaming. A difference
  of two such integers can change. The proof is open.

## Decisions

1. **Every top-level statement is expanded in the newest world,** wherever it stands, also as a part of a returned
   `toplevel`. This departs from 1.14 under ADR 0001: the bug is shown and recorded, and the repair is what the manual
   says. It is simpler too. The case goes into `variants/` with #1448.
2. **Within one statement all macros share one world,** as in 1.14, also those in the code that a macro returns, because
   the lowerer is written so and nothing speaks against it. Only the parts of a returned `toplevel` are statements of
   their own, by decision 1.
3. **The step after `include` belongs to the spelling,** as in Julia. Three releases and both lowerers do it, and the
   source calls it a special case, so it isn't a proven bug.
4. **What is read belongs to the value that is called.** The shortcut for `include("path")` is right only while the
   module's `include` is still the one that it was made with. Otherwise the statement runs as an ordinary call, or is
   refused before a file is read. The same goes for a macro's name (#3030).
5. **Expansion is one more step of `run_one`,** before lowering, because a macro can print, define and throw. It spends
   fuel from the host, and keeps the exchanges already made if it fails. A failing macro stops
   the program at the definition that contains it. `lower` stays pure and total, over expanded code.
6. **Names get their scope layers with macros (#1448), not before.** A layer is an identity, new for each expansion,
   since two expansions of one macro have separate locals. We withdraw the `Name` abbreviation: by our count of 23
   December, layers touch few proofs.
7. **`@generated` with an `else` branch takes that branch,** as Julia's interpreter does. A function that is only
   generated stays refused until something that we load needs it.

A top-level [`catch`][catch] restores the world of its `try` (#970). That doesn't undo writes to a
mutable global. Where the old bindings aren't available the evaluator can refuse (R1565, #2877).

## The way there

| Step | Done when |
|---|---|
| **1. Check the value of `include`**, #3029, in `lower/src/run.rt`, after #3379 | the example above prints `mine: v2.jl`, or is refused before any read |
| **2. `include` inside a statement,** #2355, after #2877 | both spellings give their own answer in the block |
| **3. `eval` of an `Expr`,** #2581 | a nested `eval` starts in the newest world, and the caller's world comes back |
| **4. Macros,** #1448 | the first example prints `2 2` in the module and in the file, and `1 2` in the block |

We bring the model, which still copies the first row, its generator, and ten programs in the form of `tests/conformance`.
Two of the ten hold rc2's answer to that row, and become the case in `variants/`.

## Alternatives

- **Copy the first row.** Then a statement's meaning depends on whether the one before it left code.
- **Move on after every call that reads a file.** It gives `2` where every Julia since 1.12 gives `1`.

[v1]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/frontier/rfcs/07-staged-top-level.md
[v2]: https://github.com/crutcher/verne/blob/a51b4df67/docs/frontier/rfcs/07-staged-top-level.md
[names]: https://github.com/crutcher/verne/blob/ea3f8a2bd/docs/frontier/names/README.md
[loading]: https://github.com/crutcher/verne/blob/ea3f8a2bd/docs/frontier/loading/README.md
[eval]: https://github.com/JuliaLang/julia/blob/v1.14.0-rc2/JuliaLowering/src/eval.jl#L847-L881
[manual]: https://github.com/JuliaLang/julia/blob/v1.14.0-rc2/doc/src/manual/worldage.md
[lower]: https://github.com/JuliaLang/julia/blob/v1.14.0-rc2/JuliaLowering/src/desugaring.jl#L2019-L2028
[modules]: https://github.com/crutcher/verne/blob/e287c9f27/docs/design/modules.md#the-layers
[world]: https://github.com/crutcher/verne/blob/e287c9f27/docs/design/world-age.md?plain=1#L163
[runone]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/lower/specs/Run.antt#L375-L386
[here]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/lower/specs/Run.antt#L622-L646
[joined]: https://github.com/crutcher/verne/issues/3087#issuecomment-8132833020
[fix]: https://github.com/crutcher/verne/issues/3029#issuecomment-8171587802
[store]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L1193-L1210
[layers]: https://github.com/crutcher/verne/issues/3696#issuecomment-8203126727
[place]: https://github.com/crutcher/verne/issues/3538#issuecomment-8201915033
[rename]: https://github.com/crutcher/verne/blob/e287c9f27/adr/0010-foreign-call-environment/0008-world-age-renaming.md
[catch]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L203-L224
[raw]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/Reflect.antt#L1363-L1370
