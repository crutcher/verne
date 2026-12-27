# What a third argument can break

**Use the same throw twice.** Put `m = typemin(Int64)`.
Julia's test that `lcm(m,1)` throws selects checked absolute value
for `lcm(x,1)`. Now insert zero, which should force the answer to
zero. The order matters.

| Law for every Int64 x | Insert first | Insert last |
|---|---|---|
| `lcm(0,x) = 0` | `lcm(0,m,1)` throws OverflowError | `lcm(m,1,0)` returns 0 |
| `gcd(1,x) = 1` | `gcd(1,m,0)` throws OverflowError | `gcd(m,0,1)` returns 1 |

*Proved.* AnTT checked the binary laws in the existing arithmetic image
and the four concrete endings after 1,400 quiet moves in a fresh image.
See [Inferred](./laws/checked/Inferred.antt) and
[Contrast](./laws/checked/Contrast.antt). Both trust the exporter.
The cache-free checks accepted all three targets without holes.
[Repeat the study](./laws/README.md) from the checkout root with

```sh
nice -n 19 bun docs/frontier/rfc02/round-1227/tests-to-laws/laws/run.ts --export --cold
```

## What the tests determine

*Ran.* Julia 1.14.0-rc1 replayed 61 binary assertions at five signed
widths in `test/intfuncs.jl:10–154`. Group the Int64 rows by function,
fixed position and value. Of 43 groups, 30 have a success and at least
two distinct other inputs. Try a constant, copy, absolute value and
checked absolute value. **20 groups fit none, 10 fit exactly one.**
Even the constant `typemax(Int64)` fits the successes for `lcm(x,1)`
(lines 106, 120). Only checked magnitude survives line 128.

*Proved.* Two constant guesses of 12 fail at zero. The eight survivors
are the two binary laws above, plus `gcd(0,x)` and `lcm(1,x)` giving
the magnitude or OverflowError at `m`, all in both orders.
[WordFacts](./laws/WordFacts.antt) specializes existing theorems.
We chose these families and candidate forms with the source open.
The tests alone cannot establish intent.

*Read.* `base/intfuncs.jl:98–101,161–162` promises zero for any zero
but evaluates the right pair first. *Ran.* Of 305 front insertions,
exactly the 50 from throwing rows threw. All 610 middle and end
insertions returned the constant. Across **all 65,536 Int8 pairs**,
the front failed exactly when the mathematical answer for the right
pair exceeded 127. That happened 3 times for GCD and 58,501 for LCM.
Both other positions always worked.

*Ran.* Changing the constant to unsigned gave 20 LCM and 10 GCD
InexactErrors in 150 trials each. `lcm(UInt16(0),typemin(Int8))` failed.
Swapping returned zero. *Read.* The methods take the magnitude at
different widths (`base/intfuncs.jl:146–158`).

## A wrong answer that fits

*Ran.* Given strict or inclusive powers above or below the input, seven
tests at `test/intfuncs.jl:411–420` select the inclusive rules. For bases
2–16 at ten integer maxima, exact multiplication refuted **5 of 150**
`prevpow` answers. `prevpow(8,typemax(Int64))` gave `m` instead of
`8^20`. All 150 mathematical `nextpow` results were out of range.
134 calls threw OverflowError and 16 returned less than the input,
including `nextpow(Int8(7),Int8(127)) == 97`.

*Read.* `prevpow` promises the greatest power at most the input and
checks overflow one product late (`base/intfuncs.jl:672–675,694–712`).
*Ran.* At the UInt128 maximum all 4,097 bases `2^64 + d` for
`d = 0…4096` gave a log estimate of 2 and a wrong result. All but one
were positive. *Proved.* [Square.between](./laws/Square.antt)
shows why. For `1 ≤ d ≤ 2^62`, **given exponent 2**, the integer
correction model keeps a wrapped value strictly between the base and
its true square. The logarithm is outside this proof.

*Guess.* Try inserting a deciding argument into throwing pairs from
fresh functions. [Issues and stopping tests](PROPOSALS.md).
