# Running a file’s methods from source

If the tree finishes a supported file, every finished lowered run gives
the same value or error, process and binding state. There is a fuel bound
above which every lowered run finishes.

## A file that returns 5

```julia
struct Two end
Base.iterate(::Two) = (2, 3)
Base.iterate(::Two, i) = i < 4 ? (i, i + 1) : nothing
function total(xs)
    s = 0
    for x in xs
        if x == 2
            continue
        end
        s = s + x
        if x == 3
            break
        end
        s = 70
    end
    while true
        s = s + 1
        if s == 4
            continue
        else
            break
        end
        s = 80
    end
    s
end
total(Two())
```

The first `iterate` yields 2. The continue calls the second method,
which yields 3. The break keeps 3 and the while loop adds two. AnTT
computes the result and checks that it is 5.

Start with [Transfers](examples/Transfers.antt) for this application,
[Imports](files/Imports.antt) for the file theorem and
[Programs](methods/Programs.antt) for calls back into source.

## What the theorem requires

`Imports.program` compares the tree with `RunWith.steps_w`.
Each reached statement must pass the form and size checks, including
both arms of a branch. A throw or resolution error can end the file.
The tree must finish at its own budgets. `Imports.file` gives the
result for `Run.run_program_from`. Fallible writes use a separate
driver in [Script](files/Script.antt).

Both sides share resolution, dispatch in the frame’s world, frame
setup and parts of definition installation. The tree looks up the
resolved source of a supported explicit method by the body number
selected by dispatch. This works even for callbacks during installation.
Preloaded code and generated constructors run as lowered code.

The proof covers nested calls, operators, indexing with `begin` and
`end`, chained comparisons, short circuiting, assignment, loops,
returns, and cases of destructuring, local methods, modules,
[keywords and defaults](examples/KeywordCases.antt) and
[splats](examples/SplatCases.antt). A [catch](examples/CatchCases.antt)
receives the thrown value. Exhaustion cannot be caught. A refusal
bypasses handlers.
[UserRethrow](examples/UserRethrow.antt) checks a limitation of the
pinned evaluator. A call spelled `rethrow()` or `Base.rethrow()` is
refused even inside catch. The internal call emitted for cleanup has
a different operand and rethrows the current exception.

The general proof excludes jumps in protected arms, `finally`, handlers
mixed with rebinding in the same code vector and module methods that
require rewriting global references. Seven [individual checks](examples/Checked.antt)
cover cleanup and jumps separately. See [PORT.md](PORT.md) for the missing steps.

## Exact loop fuel

Start at `Process.start` with global `n` set to any nonnegative Int64.

```julia
f(x) = x + 1
x = 0
while x < n
    global x = f(x)
end
x
```

The tree needs **n + 1** tests. The minimum uniform allowance per
lowered statement is **13n + 8**. Each trip costs 13 and the last test
and exit cost 8. Statements start with fresh fuel, so the file takes
their maximum ([Trip](examples/Trip.antt), [Laps](examples/Laps.antt)).

## Check from the repository root

```sh
nice -n 19 bash docs/frontier/rfc02/source-methods/run.sh --no-cache --sample --programs
```

Allow about eleven minutes on one core. Use Bash, Git, tar, Bun, GNU sed and coreutils, Rattle and AnTT at
`3237c149`. Set `RATTLE` to the Rattle checkout with generated logic
if it is not a sibling and `ANTT` to the checker if needed. Git must
have `efe436913` locally. The script archives its crates into fresh
scratch, adds three later proofs from `walk/lemmas` and supplies
stand-ins for generated types.

`--programs` needs `JULIA` and `VERNE` pointing to Julia 1.14.0-rc1 and
a pinned Verne build. It compares 14 programs in Julia and both engines.
`--sample` runs the [census](census), then checks the hypotheses and
recorded output for a fixed draw of 40 files. It also checks the seven
cleanup cases and the seven known differences. Omit both switches for
just the proofs and their built-in examples.
