# RFC 07: Which definitions each step of a file sees

> **Adopted by the maintainer on 2026-12-27.** Decision 1 departs from Julia 1.14 as [case 0017][case] of ADR 0001.
> Third version, against `main` at `e287c9f27`; what it says of globals and world numbers is as of `4d69d33fc`, and
> what `main` has of `include` and of annotation macros as of `4e9264474`. It replaces [the first][v1] and
> [the second][v2]. Tracking issue: #948.

*Julia means 1.14.0-rc2; the examples give the same on rc1. **Proved**: accepted by AnTT, without holes, about our
model. **Ran**: compared with Julia. **Read**: from source. A **world** is a point in the history of definitions. It
decides which methods, constants and declared globals can be seen. The value of an ordinary global isn't part of it: a
write is seen in every world. **Binding** means here what it means in Julia, a name's entry in a module, and not the
host's code that RFCs 01, 02, 10 and 12 call so.*

## What this decides

In Julia a file runs statement by statement. Each is expanded (its macros run), lowered and run, and expanding and
running can define things. This RFC says in which world a macro runs, and when a later line sees what an included file
defined: [seven decisions](#decisions). To *lower* is to turn a statement into the intermediate code that runs.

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
raises the world. 1.12 and 1.13 do that, and so does rc2 with its older lowerer. The cause is known: when an expansion
is a `toplevel`, the iterator goes on [with the world that it already has][kept]. A copy of it that reads the newest
world there prints `2` (ran). [Case 0017][case] has the details. The third row is another matter: a block is one
statement, and the manual doesn't rule out one world for all its macros.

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

- **Modules and imports** follow [modules.md][modules]. [world-age.md][world] describes the step after `include`.
  `Core.@latestworld`, the same step written out, works at top level (#3711). The step after an `include` inside a
  statement is still part of #2355.
- **The top level is staged.** [`run_one`][runone] takes one statement, or the start or end of a module, and runs it
  in the process that the earlier ones left. A program's own `macro` definitions wait for #1448.
- **[The loader checks the value of `include`][here]** (#3029). A statement that is just `include("path")` makes the
  binary read the file (#2355) only if the name still holds the current module's own loader (`include_here`). If the
  program gave the name another meaning, the statement is an ordinary call:

  ```julia
  const include = path -> println("mine: ", path)
  include("v2.jl")      # Julia prints  mine: v2.jl
  ```

  The conformance test [`multi/include_binding`][binding] has two such programs. Three things are still open in #2355.
  An `include` that was imported from another module is refused, and so is a missing one. An alias, or a call inside a
  block, is an ordinary call: a user's method can run there, but no file is read.
- **Annotation macros go by what their name means** (row `lower.source-macros`, #3030). `@inbounds` is dropped only if
  the name is `Base`'s in that module, and a name of unknown origin is refused. What an included file imports isn't
  followed yet.
- **A definition is refused if one of its macros can't be expanded,** also if nobody calls the method (row
  `lower.method-expansion`, #3064). A macro that `Base` has and Verne can't expand yet stops the program only when it is
  reached. The check doesn't foresee every error of an expansion.
- **A new global** moves the running code to the newest world. In `x = (g(); f())` that happens after
  `g()` and before `f()`, in rc2 and [on `main`][place] (#3538). `main` has [one kind of global][kinds], as rc2
  does: a type, which is `Any` if none is given, and perhaps a value (#3728).
- **The numbers of worlds** needn't be Julia's. Two runs count as the same if their worlds come in the same order and
  move on at the same places ([the rule][rename], proved in #3540 for the machine and both tree evaluators, under a
  binding that sees only the order). A program can read the number: `Base.get_world_counter()` gives [what the binding
  answers][raw], and for the `verne` binary that is Verne's own count. Comparing two of them is safe, but the
  difference between them isn't Julia's.

## Decisions

1. **Every top-level statement is expanded in the newest world,** wherever it stands, also as a part of a returned
   `toplevel`. This departs from 1.14, whose behaviour is a proven bug: #3060. It meets ADR 0001's conditions 1 to 4 in
   [case 0017][case], and the repair is what the manual says. It is simpler too. #1448 builds it, with a test that holds
   rc2's answer beside ours.
2. **Within one statement all macros share one world,** as in 1.14, also those in the code that a macro returns, because
   the lowerer is written so and nothing speaks against it. Only the parts of a returned `toplevel` are statements of
   their own, by decision 1.
3. **The step after `include` belongs to the spelling,** as in Julia. Three releases and both lowerers do it, and the
   source calls it a special case, so it isn't a proven bug.
4. **What is read belongs to the value that is called.** The shortcut for `include("path")` is right only while the
   module's `include` is still the one that it was made with. Otherwise the statement runs as an ordinary call, or is
   refused before a file is read. The same goes for a macro's name (#3030).
5. **Expansion is one more step of `run_one`,** before lowering, because a macro can print, define and throw. It
   spends the statement's fuel. If it fails, what it has printed and defined stays. A failing macro stops the program
   at the definition that contains it. `lower` stays pure and total, over expanded code.
6. **Names get their scope layers with macros (#1448), not before.** A layer is an identity, new for each expansion,
   since two expansions of one macro have separate locals. We withdraw the `Name` abbreviation: by our count of 23
   December, layers touch few proofs.
7. **`@generated` with an `else` branch takes that branch,** as Julia's interpreter does. A function that is only
   generated stays refused until something that we load needs it.

A top-level [`catch`][catch] goes back to the world of its `try` (#970). That doesn't undo what was written to a
global. Where Verne no longer has a name's old entry, it can refuse (code R1565, #2877).

## The way there

| Step | Done when |
|---|---|
| **1. Check the value of `include`**, #3029, in `lower/src/run.rt` | on `main`: a file is read only for the module's own loader |
| **2. `include` inside a statement,** #2355 | both spellings give their own answer in the block |
| **3. `eval` of an `Expr`,** #2581 | a nested `eval` starts in the newest world, and the caller's world comes back |
| **4. Macros,** #1448 | the first example prints `2 2` in the module and in the file, and `1 2` in the block |

We bring the model, which still copies the first row, its generator, and ten programs in the form of `tests/conformance`.
Two of the ten hold rc2's answer to that row, and become the test of case 0017 with #1448.

## Alternatives

- **Copy the first row.** Then a statement's meaning depends on whether the one before it left code.
- **Move on after every call that reads a file.** It gives `2` where every Julia since 1.12 gives `1`.

[v1]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/frontier/rfcs/07-staged-top-level.md
[v2]: https://github.com/crutcher/verne/blob/a51b4df67/docs/frontier/rfcs/07-staged-top-level.md
[names]: https://github.com/crutcher/verne/blob/ea3f8a2bd/docs/frontier/names/README.md
[loading]: https://github.com/crutcher/verne/blob/ea3f8a2bd/docs/frontier/loading/README.md
[eval]: https://github.com/JuliaLang/julia/blob/v1.14.0-rc2/JuliaLowering/src/eval.jl#L847-L881
[manual]: https://github.com/JuliaLang/julia/blob/v1.14.0-rc2/doc/src/manual/worldage.md?plain=1#L83-L86
[kept]: https://github.com/JuliaLang/julia/blob/v1.14.0-rc2/JuliaLowering/src/eval.jl#L100-L128
[case]: ../../../variants/0017-macro-world.md
[kinds]: https://github.com/crutcher/verne/blob/4d69d33fc/docs/design/world-age.md?plain=1#L203-L208
[lower]: https://github.com/JuliaLang/julia/blob/v1.14.0-rc2/JuliaLowering/src/desugaring.jl#L2019-L2028
[modules]: https://github.com/crutcher/verne/blob/e287c9f27/docs/design/modules.md#the-layers
[world]: https://github.com/crutcher/verne/blob/e287c9f27/docs/design/world-age.md?plain=1#L163
[runone]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/lower/specs/Run.antt#L375-L386
[here]: https://github.com/crutcher/verne/blob/4e9264474/crates/verne/lower/specs/Run.antt#L640-L648
[binding]: https://github.com/crutcher/verne/blob/4e9264474/tests/conformance/multi/include_binding/main.jl
[joined]: https://github.com/crutcher/verne/issues/3087#issuecomment-8132833020
[place]: https://github.com/crutcher/verne/blob/4d69d33fc/crates/verne/lower/specs/Lower.antt#L1279-L1291
[rename]: https://github.com/crutcher/verne/blob/4d69d33fc/adr/0010-foreign-call-environment/0008-world-age-renaming.md
[catch]: https://github.com/crutcher/verne/blob/e287c9f27/crates/verne/eval/specs/EvalIr.antt#L203-L224
[raw]: https://github.com/crutcher/verne/blob/4d69d33fc/docs/design/world-age.md?plain=1#L249-L254
