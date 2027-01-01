# Julia's own methods

Run in the parent directory. Use the [same setup](../README.md#run-it) as
for the smaller programs.

```sh
nice -n 19 bun flatten.ts --base
nice -n 19 bun flatten.ts --build 'reverse!'
nice -n 19 bun flatten.ts --build 'push!'
```

The first command regenerates the arithmetic suite and runs a separate
Julia check of `gcd`. `base/regenerate.sh` calls the same command.
The second checks a method with an array loop. The last checks the methods in the growth image.

[gcd.jl](gcd.jl) collects methods in a shared image. The selection in
[the catalog](../catalog.ts) names a source file and line. The script finds
the exact method event, carries the static parameter for Int64 and recognizes
word operations by their normal forms. The path proofs unfold these short
names when checking the moves against the definition.

| Method | Generated module | Argument supplied by hand |
|---|---|---|
| `_gcd` | BaseInner | BaseLoop proves the loop and sufficient fuel with BaseNumbers. |
| `gcd` | BaseOuter | BaseGcd supplies the callee result, covers all word pairs and uses BaseErrors for the three overflow cases. |
| `lcm` | BaseLcmPaths | BaseLcm supplies gcd and the continuation from statement 16 for all word pairs. BaseDivide proves the division guard. BaseProducts connects the product to the least multiple. |
| `isqrt` | BaseSqrtPaths | BaseSqrt continues at statement 11. Its positive case assumes a root, an estimate bound, and that the root and its whole part are ordinary numbers that fit in an Int64. On given inputs all of it is computed. Its domain case needs the sign test. BaseCorrection proves the integer correction. |

The arithmetic arguments adapt lemmas from `../../prove-base/antt/src`.
The machine used here is the definition in `../../definition`. For a named
call the script resumes with a fresh word and requires a callee proof at
that word. A path may start at top level or inside a caller. A statement
cut leaves a continuation with an arbitrary postcondition. The gcd error
cases use complete closed runs including the heap. Exhaustiveness comes
from the arithmetic proof.

[check.jl](check.jl) compares Julia 1.14.0-rc1's `gcd` with a second Julia
calculation using Int128 magnitudes and repeated remainder. The 10,000
distinct pairs include all ordered pairs of 50 edge values and 3,750 seeded
pairs in both orders. The check compares Int64 answers and inspects the type
and fields of the three expected overflows. It runs no generated code.

[reverse.jl](reverse.jl) selects the one-argument wrapper in `array.jl` and
the method containing the loop. Its invariant names the live slots in the
generated loop equation. [Reversal](../src/Reversal.antt) proves the result
for vectors at offset zero with length below 2^63. The same header returns,
the elements are reversed and the spare cells are unchanged.

[push.jl](push.jl) selects several methods from a single image. They share
the proof of `_growend!`, including copying from a nonzero offset. The
`squares` block gives the list after k iterations. The script derives the
pushed word for squares and cubes. The same loop with `i*(i+1)` stops
at the expression printer before the script checks the invariant.
[range.jl](range.jl) selects collection of a unit range in a second image.
See [Growing vectors](../README.md#growing-vectors) for the call rules,
size limits, costs and the three probes in [beyond.jl](beyond.jl).
