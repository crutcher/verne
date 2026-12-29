# Which boundary did the calculation cross?

## Length and endpoints answer different questions

The entire signed integer range is nonempty. Its machine length wraps
to zero, and checked length throws. The first element of
`0:typemax(Int)` still has a valid singleton slice even though the
machine length is negative. Neither test materializes the range.

A different failure appears when asking for an empty range starting
at the smallest Int8. Its final endpoint wraps to 127 and the range
is nonempty. A negative stride on an unsigned range and the reverse
of an Int8 range with step −128 both give an empty sequence where
the corresponding operation on the materialized short vector succeeds.

## Rounding and interval membership are separate

For the smallest negative nonzero input, compare `mod2pi` with a
1,200-bit calculation. The Float64 result is **below** true 2π.
The Float32 result is **above** it. Both equal the nearest conversion
of the high-precision result. Testing the printed decimal or comparing
to a constant rounded to the same format cannot settle the strict bound.

By contrast, the conversion of 683/8195 to Float16 returns bits
`2d56`. The adjacent `2d55` is closer by an exact rational comparison.
The test also shows a directed unsigned remainder of 1 for 1 divided
by 1, and a power estimate that starts too high just below 4^29.
The stock previous-power function gets this last input right.

## A byte match may not select the needle

Searching for an ASCII letter followed by the first byte of α can
select a range that spans the whole character. Extracting that range
does not recover the needle. Replacing the needle with an empty string
erases both characters. Conversely, reversing invalid bytes can join
them into one character. Reversing the iterator of characters preserves
the two original elements.

From the repository root with Bun, `JULIA` set to 1.14.0-rc1 and
`JULIA_RC2` to rc2, run

```sh
nice -n 19 bun docs/frontier/rfc02/value-boundaries/check.ts
```

[The checks](cases.jl) use stock 64-bit Julia with `-C x86-64`.
They test the observations above. No trial runtime patch is required.
They leave the policy for a rounded result outside a strict interval open.
