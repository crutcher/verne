# RFC 07: Which definitions each step of a file sees

> **Adopted by the maintainer on 2026-12-27.** Third version, against `main` at `b08fa24ea`. It replaces [the first][v1]
> and [the second][v2]. Tracking issue: #948.

*Julia means 1.14.0-rc2; the examples give the same on rc1. **Proved**: accepted by AnTT, without holes, about our
model. **Ran**: compared with Julia. **Read**: from source. A **world** is a point in the history of definitions: code
that runs in a world sees what was defined up to then.*

## What this decides

A file runs statement by statement. Each is expanded (its macros run), lowered and run, and expanding and running can
define things. This RFC says in which world a macro runs, and when a later line sees what an included file defined:
[seven decisions](#decisions).

How a name is looked up and a file loaded is in [names][names] and [loading][loading], and #3087 joins the two.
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
  the first run. We repeated the check for this text. Five programs written by hand, without the generator, match too:
  both spellings, the module and the file, a user's `include`, and a macro late in a block.
- **The corrected rule** (decision 1) changes 246 of the 300 traces, which were drawn to hit such cases. If every macro
  also runs in the newest world, the model gives the trace of rc2's older lowerer for all 152 programs without a macro
  that acts inside a block. So between statements the corrected rule is the old one.

**What it isn't.** The laws are about the model, not about Julia. The model is *told* where each name leads, so general
lookup and dispatch stay open; the joined definition of names comes in #3087. One author wrote the model and the
generator. Not covered: callbacks (`include(f, path)`), computed macro names, hygiene, the text of errors, `@generated`,
and how `Base` itself starts.

## What `main` has

- **Modules and imports** are built in the layers of [modules.md][modules], and worlds for global names in #2868.
  Nothing here changes that plan. [world-age.md][world] already lists the step after `include`.
- **The top level is staged.** [`run_one`][runone] lowers and runs one statement in the process that the earlier ones
  left. `macro` definitions come with #1448.
- **`include("path")` is served between statements** (#2355). Through an alias or inside a block it is refused.
- **But [the spelling decides what is read][here].** #3029 has this for a `baremodule`. It happens in an ordinary module
  too:

  ```julia
  const include = path -> println("mine: ", path)
  include("v2.jl")      # Julia prints  mine: v2.jl
  ```

  Verne reads the file (ran, on a build of 27 December).
- **Annotation macros go by their spelling as well** (#3030), and a macro that fails in a method that nobody calls goes
  unnoticed (#3064).

## Decisions

1. **Every top-level statement is expanded in the newest world,** wherever it stands, also as a part of a returned
   `toplevel`. This departs from 1.14 under ADR 0001: the bug is shown and recorded, and the repair is what the manual
   says. It is simpler too. The case goes into `variants/` with #1448. If Julia declares its behaviour intended, we
   follow it.
2. **Within one statement all macros share one world,** as in 1.14, also those in the code that a macro returns, because
   the lowerer is written so and nothing speaks against it. Only the parts of a returned `toplevel` are statements of
   their own, by decision 1. We'd change it if Julia went back to the rule of 1.13.
3. **The step after `include` belongs to the spelling,** as in Julia. Three releases and both lowerers do it, and the
   source calls it a special case, so it isn't a proven bug. If Julia changes it, so do we.
4. **What is read belongs to the value that is called.** The shortcut for `include("path")` is right only while the
   module's `include` is still the one that it was made with. Otherwise the statement runs as an ordinary call, or is
   refused before a file is read. The same goes for a macro's name (#3030).
5. **Expansion is one more step of `run_one`,** before lowering, because a macro can print, define and throw. It spends
   fuel, and it keeps its effects if it fails. A failing macro stops the program at the definition that contains it.
   `lower` stays pure and total, over expanded code. We'd reconsider if its proofs turned out to need macros.
6. **Names get their scope layers with macros (#1448), not before.** A layer is an identity, new for each expansion,
   since two expansions of one macro have separate locals. We withdraw the `Name` abbreviation: by our count of 23
   December, layers touch few proofs.
7. **`@generated` with an `else` branch takes that branch,** as Julia's interpreter does. A function that is only
   generated stays refused until something that we load needs it.

A top-level `catch` that doesn't see what its `try` defined (#970) follows Julia, as world-age.md has it.

## The way there

| Step | Done when |
|---|---|
| **1. `include` asks its binding,** #3029, in `lower/src/run.rt`, after #3379 | the example above prints `mine: v2.jl`, or is refused |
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
[modules]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/design/modules.md#the-layers
[world]: https://github.com/crutcher/verne/blob/b08fa24ea/docs/design/world-age.md?plain=1#L163
[runone]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/lower/specs/Run.antt#L374
[here]: https://github.com/crutcher/verne/blob/b08fa24ea/crates/verne/lower/specs/Run.antt#L622-L633
