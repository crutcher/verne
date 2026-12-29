# An integer start for prevpow

This is a proposed method for two Int64 arguments. The exporter adds it to Base
in a throwaway Julia process. It leaves the checkout unchanged. The timing
script loads the same source in its own module to compare with Base.

For positive x and a above two, take the bit length b of a−1. Then a ≤ 2^b.
Set k to the highest set bit index of x divided by b, rounded down. Now

    a^k ≤ (2^b)^k = 2^(k*b) ≤ x.

Start there. A checked product either overflows, exceeds x, or gives us the
next power. Each successful product strictly increases the candidate.

## What AnTT checks

[Complete.all_words](src/Complete.antt) starts from dispatch on any pair
of 64-bit words. If x ≤ 0 it gets the target DomainError. Otherwise if
a ≤ 1 it gets the base DomainError. In the remaining cases the result
is a power a^j at most x. Every natural n with a^n ≤ x has a^n ≤ a^j.
This includes a = 2, which still uses Julia's shift.
[Edge](src/Edge.antt) identifies the exception type, value and message
reference. It makes no claim about formatting.

[Bound.safe](src/Bound.antt) checks that signed division succeeds and
that 0 ≤ k ≤ 31. [Seed](src/Seed.antt) follows Julia's actual integer
powering code once for each k. The base stays symbolic. The products
are calculated modulo 2^64, then the bound removes the final modulus.
[Machine](src/Machine.antt) gives the three transitions of the shorter
loop. The arithmetic in [Powers](../prev/src/Powers.antt) works
with those transitions and their move counts. It covers termination
and maximality, even for exponents beyond the word size.

Run `bash run.sh integer` in the [parent directory](../README.md).
The driver checks the source, lowered method and complete image digests.
The comparison with the running Base uses a separate process. It checks
powers and their neighbors with Int128 arithmetic, then times arrays
of inputs and calls with a constant base. For each row it prints the
median of nine batches of at least 500,000 calls per method, alternating
which goes first. Timings are observations about that build and machine.

## At most nine successful corrections

[Distance.nine](src/Distance.antt) proves x < a^(k+10) for the index k
computed by this method when a > 2 and x is positive. At a = 3, x = 3^39,
the initial exponent is 30. All nine corrections are needed.

The key inequality is a^13 ≥ 2^(10b). For b ≥ 5 it follows from
a > 2^(b−1). The smaller widths have minimum bases 3, 5 and 9.
If k ≥ 30, a^(k+10) is at least 3^40 and already too large.
Otherwise 10(k+10) ≥ 13(k+1). Raise the upper bound x < 2^((k+1)b)
to the thirteenth power and use the key inequality.

[Complete.bounded](src/Complete.antt) follows the exported method from
dispatch for these same inputs. It proves the result in at most 2,115
quiet moves. There are 105 to the powering call, at most 1,529 through
powering, at most nine advances of 48 moves and a final test and return
of at most 49. These are [definition steps](src/Cost.antt). The native
benchmark separately reports process CPU and elapsed nanoseconds per call.

## Julia test coverage

[base-tests.jl](base-tests.jl) adds the same specialization to Base in
a fresh process. It checks which overload Julia chooses on 256 pairs of
numeric types and looks for ambiguities with the other `prevpow` methods.
Only the pair of Int64 types should change. It then runs four unmodified
test sets from the pinned Julia repository. Those are lines 478–536 and
984–999 of `test/intfuncs.jl` and lines 2238–2273 and 2279–2292 of
`test/numbers.jl`. These are native tests. The proof covers Int64.
