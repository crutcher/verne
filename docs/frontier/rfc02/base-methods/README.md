# What does a call to Base do?

[The table](TABLE.md) follows 117 calls in Verne’s small Base for **every
input** of the indicated types. The first section is about Julia code.
63 calls return through a method written in Julia. Another 14 return
directly through builtins, eight raise Julia’s `MethodError` and 32 stop
at a limitation of Verne. Of those 32, 24 lack a binding (23 names)
and eight hit an unsupported call.

* `x != y` on Int64 enters `base/operators.jl` at line 323. It returns
  true exactly when the two integers differ.
* `Base.mul_with_overflow(x, y)` on Int64 returns the product wrapped into
  Int64 and a flag saying whether the mathematical product was out of range.
  For `typemin(Int64)` and `-1` that gives `(typemin(Int64), true)`.
* `findlast(!, (x, y))` for two Bools returns 2 if y is false, otherwise 1
  if x is false, otherwise `nothing`. At 32 elements this public function
  switches to a loop. In Verne it stops before examining any element.

## Reproduce the table and loops

Use Linux, Bun, Git, tar and a Rattle checkout at
`3237c1496bb7566637d2bacf51c67d8c984d4e56` with its matching AnTT.
Set `RATTLE_ROOT` to that checkout (default, a sibling named `rattle`)
and put `antt` on PATH or set `ANTT` to the executable’s absolute path.
Use a full clone containing the Verne commit below. No Julia, Bazel,
network access or package installation is needed.

From the repository root, run

```sh
nice -n 19 bun docs/frontier/rfc02/base-methods/run.ts --cold
```

On a shared Linux machine the command took 627.57 seconds, including
215.48 seconds for the final proof check. Peak resident memory was
5.93 GiB. The checker’s memory limit is 10 GiB. This run used an
export of the research branch at `4eb1432559c4840e26b4f8150f50f829b0aeaef6`,
this folder and the local Git object database. The command prints
its temporary directory, per-stage times and peak memory on Linux.
It leaves the project and logs there for inspection. Set `EVAL_WORK`
to choose its parent. Without `--cold`, AnTT may reuse checked imports.
With it, discovery may still use the cache, but the final check elaborates
and checks all theorems and their imports again with `--no-cache`.
The command compares regenerated [Rows.antt](Rows.antt), [TABLE.md](TABLE.md)
and the five generated modules for [sum.jl](sum.jl) byte for byte with
the files here.

To try one signature or one program, run either command below.

```sh
d=docs/frontier/rfc02/base-methods
nice -n 19 bun "$d/run.ts" '>' Int64 UInt8
nice -n 19 bun "$d/run.ts" --loop "$d/squares.jl"
```

You can also pass `--input file.tsv` in the format of [asked.tsv](asked.tsv).
Use `--image PATH` to reuse a previous run’s `Bake.out`. The checker still
verifies the image. Custom results stay in the temporary directory.
A missing formula gives a row without a theorem and exit status 2.
A failed proof aborts.

## What the table checks

[project.ts](project.ts) exports `crates/` at
`92cd401b1784fbfc40c6932d00aa5e62f86c83c1` from the local Git database.
That is the code the claims concern, even on an older research branch.
Only specs, lemma libraries and types reconstructed from the Rattle
declarations by [types.ts](types.ts) enter the proof project.
The script appends one visibility declaration to the temporary copy of
`eval/specs/Unheld.antt` so that AnTT can reduce the private lookup.

```antt
pub unfolding readHeads = (head_at)
```

1. [Tie.antt](Tie.antt) checks that parsing the prelude succeeded,
   running it returned normally and the resulting process equals
   `base_process`. The printed process used to speed up the search must
   equal that same process. [Reduce.antt](Reduce.antt) lists the definitions
   the checker can open.
2. [Call.antt](Call.antt) reads the global, calls it and returns its result.
   Credit for Julia source requires the call step to enter a body, a matching
   dispatch winner and the body’s source offset. The theorem also gives
   the outcome of `eval_ir_in` with `prelude_fuel`, including the innermost
   uncaught error’s location when applicable.
3. [proof.ts](proof.ts) compares symbolic results with a [vocabulary](formulas.ts)
   of candidate expressions by argument types. The pair searches use all
   four Boolean pairs. AnTT checks the chosen expression and its
   simplification under the type bounds. No individual row needs a
   handwritten proof. [Digits.antt](Digits.antt) uses two builtin rows to
   characterize the 150,994,935 packed Char words for which `isdigit`
   holds and `isascii` fails.

The first 40 requests were fixed in advance. The other 80 include three
repeats. The table counts written names with their argument types.
For example, `xor` and `⊻` are two rows for the same builtin.

The shared table code in AnTT is 330 lines including comments and
blank lines. Of those, 153 list definitions for reduction. The loop
adds 238 shared lines in `LoopSource`, `Fuel` and `Induct`. The separate
Char and tuple theorems and the study entry point add 108. The generator
writes all 1,239 lines of `Rows` and the 423 lines for the main loop in
`Program`, `Spine`, `Turn`, `Effects` and `Conclusion`.

## A loop, including the last unit of fuel

The only two explicit loops in this prelude are in `base/tuple.jl`.
[Threshold.antt](Threshold.antt) checks both public calls at their cutoff,
separately from the table. For **every Boolean tuple of length 32**,
`findfirst(!, t)` stops at the missing `eachindex` and `findlast(!, t)`
at the unsupported `reverse(1:length(t))`. So the experiment installs a
program-defined function after loading the same Base.

```julia
function s(n)
    t = 0
    while n > 0
        t += n
        n -= 1
    end
    t
end
```

For every Int64 input put k = max(input, 0). Each row gives the value
before wrapping into Int64. With less than the stated fuel, even one
unit less, the result is `out_of_fuel`.

| Program | Added per turn | Result | Minimum initial fuel |
|---|---|---|---|
| [sum.jl](sum.jl) | n | k(k+1)/2 | 12 + 15k |
| [affine.jl](affine.jl) | 2m+3 | k(k+4) | 12 + 19k |
| [squares.jl](squares.jl) | n² | k(k+1)(2k+1)/6 | 12 + 18k |

At the CLI budget of 2⁶², the last successful k for `s` is
307,445,734,561,825,859. Fuel starts at the call, after the definition
has run. A method and its caller’s continuation each get a copy of the
remaining fuel. The threshold therefore measures the initial budget.
Counting every instruction executed would give a different number.

[LoopSource.antt](LoopSource.antt) checks the parse of the function bytes,
normal installation after `base_process` and entry from the caller.
[loop.ts](loop.ts) reads the lowered jump targets. It follows one turn
with unknown counter, accumulator and old instruction values.
[Spine.antt](Spine.antt) exposes the resulting frame. For `s`, the first
test of `n > 0` calls a Julia method. Its lookup grows the type store from
281 entries to 282. The generator tries the process after one test as
the starting point for later turns. It must show that another test keeps
the same process and that starting with the original store gives the
same result at every fuel budget.

The generator adds up the increments it sees at counters 1, 2 and 3.
Together with zero these give four points. Forward differences fit a
polynomial F through them. The proposed invariant is

    accumulator + F(remaining turns)    modulo 2⁶⁴.

[Turn.antt](Turn.antt) checks the entire turn, preservation of the sum,
decrease of the counter, the exit and every short fuel prefix. The
samples only propose a formula. The proof must work for all counters.
[Induct.antt](Induct.antt) then proves the result by induction on k.
[Conclusion.antt](Conclusion.antt) states the formula and the exact cutoff.
[Effects.antt](Effects.antt) proves the final process by induction on fuel.
The theorem `Conclusion.complete` gives the entire pair returned by the
evaluator. For `s` there are exactly three final processes, independent
of n. The number of entries in Verne’s type store distinguishes them.

| Initial fuel | Final process | Type entries |
|---|---|---|
| 0 or 1 | As it was just after installing `s` | 280 |
| 2 through 6 | After entering `s` | 281 |
| 7 or more | After starting the first call to `>` | 282 |

Instruction 5 enters body 128. [Turn.lookup](Turn.antt) checks the
type counts immediately before and after that step. At seven units
the comparison itself cannot finish, yet the new type is already in
the store. A shortcut that simply returns the sum or reports exhaustion
would miss that change.

The temporary project also contains `AffineConclusion` and `SquaresConclusion`.

## Limits

The rule expects a unary countdown by one in this slot layout, with a
zero-initialized accumulator, a sum with nonnegative polynomial coefficients
of degree at most three, a process that stabilizes by the first test,
no early return and one back edge. It can miss equivalent programs.
An unsupported shape or unproved candidate stops the run.

These are statements about the pinned **Verne specification**. Calls start
from a three-instruction caller with literal arguments or a named predicate.
The table tracks the call’s outcome and route. The loops also track the
final process at every budget.
Neither experiment covers arbitrary caller text, terminal output, the compiled
binary or full Julia. The reconstruction of types, table wording and conversion
of offsets to source lines are outside the proof. The checker sees the
formulas and offsets. The script checks the prelude constants against the
pinned files. It does not compare those files to an external Julia checkout.
As with the other specs, the checker uses the native nat, char and string
extensions.
