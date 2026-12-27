# Check the result at the point where it must fit

***Ran.*** On Julia 1.14.0-rc2, the patched methods give
`OverflowError` for `nextpow(Int8(7), Int8(127))`, zero for
`lcm(0, typemin(Int64), 1)` and one for `gcd(1, typemin(Int64), 0)`.
A power that grows past the limit cannot come back. A partial GCD can
shrink. Any zero can still take an enormous LCM to zero.

**Yes, the upstream change covers UInt128.** ***Read.***
[Julia PR 66160 at 2ac1a18](https://github.com/JuliaLang/julia/pull/66160/files)
starts integer `prevpow` one exponent below the estimate, floored at zero.
It tries up to two multiplications, stopping before overflow or overshoot.
For `a = 2^64 + 1`, the square is `2^128 + 2^65 + 1`.
The low 128 bits look plausible. The overflow bit rules it out.

***Ran.*** Loading just that method in a separate process changed
`prevpow(8, typemax(Int64))` from the signed minimum to `8^20`, and
the UInt128 example from `2^65 + 1` to `2^64 + 1`. Both agree with
repeated BigInt multiplication. I left `prevpow` unchanged on the branch.
This command shows the branch first and the upstream method separately.

```sh
nice -n 19 bash docs/frontier/rfc02/round-1227/julia-repairs/round2.sh "$EVAL_WORK/julia" --complete
```

## What the small integers caught

***Ran.*** All 1,048,576 pair checks passed on the branch. That covers
every Int8 and UInt8 pair, including mixed types, for both powers, GCD
and LCM. I checked result types, domain errors and overflows. Stock rc2
had **17,820** differences in `nextpow` and **1,024** in mixed GCD and
LCM calls. Even `nextpow(Int8(17), 18)` returned a believable 33. The
true answer 289 wrapped to a number above both 17 and 18.

***Ran.*** The rebuilt Base image also passed **134,742,016** GCD and
LCM calls. Every ordered pair and triple within each eight-bit type ran
as a vector and as separate arguments. The reference combines pairs
with BigInt and each distinct exact result with every third operand.

***Ran.*** The shorter run without `--complete` skips most overflowing
LCM triples. It caught **305,780** premature overflows on stock, including
254 two-element GCD vectors. The initial zero and the signed minimum
overflowed before the second element could reduce the answer. See
`docs/frontier/rfc02/round-1227/julia-repairs/README.md` for commands. All counts are tests, with no AnTT proof.

***Read.*** Local Julia branch `verne/1.14.0-rc2-library`, after
`86a419c312`. Each change includes regression tests.

| Commit | Decision in `base/intfuncs.jl` |
|---|---|
| `60f786ee69` | Check exponentiation and each correction product, lines 704–715. |
| `40893b05a0` | Reject a shift into the sign bit or out of range, lines 696–701. |
| `d35ff18397` | Preserve the magnitude of a signed minimum on unsigned promotion, lines 146–159 and 318–322. |
| `a716b6d42f` | Keep the GCD unsigned until the result is known, lines 169–182 and 218–220. |
| `66db8e85a8` | After LCM overflow, look only for a zero, lines 186–207. |

***Ran.*** The regular suite at `3fa738ce67` passed 1,372,716 integer
checks, including every eight-bit GCD and LCM pair against BigInt. The
number suite passed 1,341,641 with one marked broken. All round-one
probes still pass. Repeat with `docs/frontier/rfc02/round-1227/julia-repairs/check.sh` as in `REPORT.md`.

## A local name in an annotation

***Ran.*** In both lowerers, renaming the local U to T in
`f(x::(let U=Int; U end)=1; k::T) where T = k` now preserves the
answer to `f(k=1)`. In `let T=T; T end`, the initializer still reads
the outer T. A keyword of the wrong type still raises `TypeError`.

***Read.*** In `4891dc2b24`, `JuliaLowering/src/desugaring.jl`
lines 2413–2456 and 2791–2832 ask the scope resolver about ambiguous
references in the expanded argument types. In `5f87e9d000`,
`src/julia-syntax.scm` lines 291–356 and 712–722 use the same
substitution for finding and replacing free occurrences in `let`
and `where`. Previously JuliaLowering read an unbound T and flisp
rewrote a binding site.

***Ran.*** Both passed all 183 keyword tests. Default syntax had
2,028 passes and five marked broken. Legacy syntax still had the
same ten failures and four errors at the same lines as in round one.
The JuliaLowering functions and IR group passed 1,220 and 544 checks,
with two marked broken. The full suite and two other groups timed out.

***Ran.*** Moving the shadow into a bound, `S<:(Vector{T} where T)`,
still breaks JuliaLowering. Flisp gets that case right but fails on
renamings in lambdas, generators and comprehensions. JuliaLowering
passes all three. See `bounds.jl` and `annotation_forms.jl` in `docs/frontier/rfc02/round-1227/julia-repairs`.

***Guess.*** Resolve the dependencies of each bound once, before
selecting wrapper parameters. The control is `S<:AbstractVector{T}`,
where the outer T really matters.
