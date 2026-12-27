# Let the definition fix the optimization

**Guess.** Cut goal 3's finish line of settling every “never throws”
mark outside C. Keep the counterexamples. Put the proof at the caller.
Even a perfect verdict on throws would miss the lost writes below.
Knowing the effect promise is false still leaves open which calls
the caller may safely drop.

Ask Julia for optimized code and check it on the definition. If the
answer changes, **run the definition on variables, read off the return
and the writes that survive, and give those back to Julia as a new
program.** Check what Julia does to that one too.

**Proved.** In the example below, Julia's three optimized statements
give two constants where the caller expects two inputs. The replacement
takes **two statements** and agrees with the lowered image for every
`Int64` triple and every starting word in the cell
(`synth_three` in the generated `src/Decision.antt`).
**Ran.** Julia compiled and ran the replacement.

## One promise, three decisions

**Read.** The discarded array problem was known
(`docs/frontier/rfc02/marks/programs/known_convert.jl`, lines 1–6).
Julia's array constructor promises freedom from effects and fills the
array (rc1 `base/array.jl`, lines 445–458). Here the user's conversion
to `Int` stores its argument in `LAST[]` (`docs/frontier/rfc02/round-1227/check-one-call/cases.jl`, lines 1–10).

```julia
function three(x, y, z)
    LAST[] = 0
    Int[Reading(x)]
    Int[Reading(y)]
    result = LAST[]
    Int[Reading(z)]
    result
end
```

**Proved.** Within 773 moves the lowered image returns `y` and leaves
`z` in the cell. Julia's optimized statements give zero twice. All three
array calls use the same method and types. Here are all eight ways to
withhold permission to drop calls, with the exact results for all inputs
(`three_source` and `three_mask0` through `three_mask7` in the generated
`src/Decision.antt`).

| Calls protected | Return | Final cell |
|---|---|---|
| none | 0 | 0 |
| first | x | x |
| second, with or without first | y | y |
| third | 0 | z |
| first and third | x | z |
| second and third, with or without first | y | z |

Protecting only the second passes **every test of the return value**.
It loses the third write. Protecting the last two works in 13 statements
(`approve_three`). In the one-call example the change from `(x,x)` to
`(0,0)` happens across the first compaction pass (`src/Checks.antt`,
`transition`).

**Ran.** The script clears the effect-free bit on subsets of unused
calls in private copies of Julia's intermediate code. It runs the rest
of Julia's passes and picks sites 11 and 17. **Read.** This veto alone
cannot diagnose a bad mark. Any one of three missing flags can prevent
deletion (rc1 `Compiler/src/optimize.jl`, lines 60–64 and 1116–1119,
and `Compiler/src/ssair/ir.jl`, lines 2118–2139).

## Skip the search

**Ran.** AnTT reduced the two observations on the source to `(y,z)`.
A script turned those expressions into Julia. After optimization just
`setfield!(LAST, :x, z)` and `return y` remained. **Proved.** `synth_three`
compares the two runs directly. The proof does not trust the script's
reading of the expressions.

**Ran.** Repeat everything from the root with
`bash docs/frontier/rfc02/round-1227/check-one-call/run.sh docs/frontier/rfc02/round-1227/check-one-call/stock.jl`. On `(11,22,33)`, ordinary
rc1 and rc2 returned zero and left zero. With `--compile=min` both gave
22 and 33. Both repairs gave 22 and 33 in compiled and interpreted rc1
closures. The command leaves the images, expressions and proofs in the
directory it prints. The final check allows no holes and uses no cache.

**Ran.** After I froze the script at `066dc7dd0`, a helper who had seen
none of the examples supplied `stock.jl`. I asked for a short fixed loop
or library call on words. It changes a balance three times, sums the
square after each change and saves the balance. Starting at 51 with
changes 5, −7, 3, original and replacement returned 8241 and saved 52.
**Proved.** The first try gave `synth_stockload` for every triple and
starting balance. The source has a budget of 252 moves. The replacement
has 24 statements. All counts here come from `Inputs.antt` and
`Decision.antt`. Source budgets include dispatch. Replacements enter
the selected body directly.

## Limits and the next bet

**Read.** The repair theorems compare quiet runs on one rc1 image. They check
the integer return and every object present at startup
(`docs/frontier/rfc02/round-1227/check-one-call/src/Effects.antt`, lines 14–39). They omit fresh objects,
allocation counts, intermediate states and interrupts. The exporter,
completeness of the method set, translation of optimized statements,
compiler metadata and native execution are outside the proof.

**Proved.** `synth_caught` also restores a lost catch. The source
returns 0 and the optimized code returns 1 for every input.
**Read.** That integer is outside the documented domain of
`typeintersect` (rc1 `base/runtime_internals.jl`, lines 1217–1226).
Both this suspect and `fieldoffset` were known
(`docs/frontier/rfc02/marks/VERDICTS.tsv`, lines 83 and 85).

**Ran.** A surprise in `boundary.jl`. A conversion in a `fieldoffset`
call records the index's tag. Calling `lookup` with 17 via
`invokelatest` returns 17 on both releases. A wrapper whose whole body
is `lookup(17)` returns zero. Both return 17 with minimal compilation.

**Guess.** Build `verne check-call` now. Check the enclosing caller
after specialization. The toy reads constants, inputs, one cell,
addition and multiplication. Add a branch on an unknown input next.
Draw twenty new callers of marked methods before inspecting their
bodies. Count only checked replacements and checked counterexamples.
If even one accepted body disagrees when run as a closure, stop there
and check the translation and compiler metadata before widening coverage.
