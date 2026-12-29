# When to convert the terms of a dot product

For a least squares problem with column `[1,1]` and right side
`[2^53+1,-2^53]`, the numerator is one and the denominator is two.
Converting the two terms to binary64 first loses the unit before
cancellation. The [two equations](src/Residual.antt) reduce to bit
patterns for one half and positive zero in the arithmetic library.

[The comparison](cases.jl) checks both patterns and calls Julia's
vector left division. Stock 64-bit Julia 1.14.0-rc2 returns one half.
The equations concern a single pair of formulas. They neither verify
Julia's implementation nor assume exactness for general least squares.

From the repository root use Bun and set JULIA_RC2 to the absolute
path of Julia 1.14.0-rc2 on x86-64 Linux.
Set RATTLE and ANTT to the Rattle checkout and checker by absolute path.

```sh
nice -n 19 bun docs/frontier/rfc02/quotient-order/check.ts
```
