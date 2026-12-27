# Two CPU targets agreed 814 times. One of those tests can flip.

*Proved.* Julia tests whether two spellings of a power agree (rc1 `test/numbers.jl:2998`).

```julia
0.20675883960662367^-100 == 0.20675883960662367^-100.0
```

[Power.antt](./round3/Power.antt#L15) checks **all 256 histories** of eight Float64 multiply-adds on the exported test. S rounds the product before adding. F fuses and rounds once. The test passes **exactly when calls 4 and 8 round alike**. That gives 128 passes and 128 failures.

| Choices in execution order | Verdict |
|---|---|
| `SSSSSSSS` or `FFFFFFFF` | true |
| `SSSFSSSS` or `SSSSSSSF` | false |

*Proved.* Those calls have identical operands, function, line and statement number. [Policy.antt](./round3/Policy.antt#L55) proves **every policy keyed by that site and its operands passes**. [Pattern.antt](./round3/Pattern.antt#L78) checks the forks and shares a continuation only when the entire successor states agree.

*Read.* Both routes reach `pow_body`. One requests inlining, the other an out-of-line call (rc1 `base/intfuncs.jl:478`, `base/special/pow.jl:16–20,58–69,149–151`). *Ran.* Native rc1 and `-C x86-64` both passed. The reversal uses independent choices in the model. I saw no compiler fail this test.

## A real return becomes an exception

*Ran.* I ran these top-level statements on the same machine, changing only the CPU target.

```julia
z = complex(-0.6,-0.8)
w = conj(z)
p = muladd(z,w,0.0)
Float64(p)
```

Generic rc1 returned **1.0**. Native threw **InexactError**. Its imaginary component was −2.6645352591003756e−17. *Read.* Julia checks for an exactly zero imaginary part (`base/complex.jl:44–45,149,355–357`). I took the components from `LinearAlgebra/test/qr.jl:249`. The conversion is a new use of those inputs.

*Ran.* A helper who had not seen my reasoning independently reproduced the reversal and its limit. Compute the conjugate inside a one-argument function and both builds succeed. The native listing subtracts a product from itself. Pass the operands separately and it fuses.

*Proved.* [Complex.antt](./round3/Complex.antt#L25) checks Julia’s `isreal` guard and all eight paths for each of 52 more inputs, `z = a + ai` with `a = 1 + 2^(-j)`. For j from 1 through 26 all pass. For 27 through 52 the last choice alone decides. *Ran.* Native with separate arguments rejected exactly those last 26. Generic rejected none.

## How unusual?

*Ran.* The [predeclared screen](./round3/PLAN.md) extracted 814 Boolean expressions on single lines. There were 13 from 1,241 corrected inputs, 18 Base examples, three standard library lines and 780 Julia test lines. Most loops and local variables fall outside this rule. It cannot estimate prevalence in applications.

*Ran.* In the corrected archive, 40 of 1,163 recorded runs reached `muladd_float`. Only 53 programs had paired outputs. The only stdout change was a hardware query (`C095.in:23,34`).

*Ran.* The interpreter saw no Float64 `muladd` in 620, identical local arithmetic in 161 including one longer retry, and changed intermediates with unchanged decisions in 32. One reversed.

*Proved.* [All 13 corrected expressions](./round3/Outside.antt#L20) keep their answers, including four false. Twelve have no choices. `ℯ^(im)π ≈ -1` survives all 17. Across the screen that leaves **800 unknown**, 13 stable and one reversible. Proofs fix the image, quiet thread zero and feature answers, varying only direct Float64 `muladd_float`.

*Ran.* A surprise outside the screen. All six 5,000-point accuracy tests passed, but three changed **every index tied for worst error** on identical input grids (rc1 `test/math.jl:794–806`).

*Guess.* Ask the nightly job for the weakest relation that preserves the verdict. “Make these two calls agree” keeps both valid policies available.

*Ran.* [Replay](./round3/README.md) from the root. Append `screen` for the corpus or `controls` for the grids.

```sh
nice -n 19 taskset -c 17 bun docs/frontier/rfc02/round-1227/rounding-choices/round3/run.ts
```
