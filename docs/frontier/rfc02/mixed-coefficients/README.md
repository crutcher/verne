# A gcd can be right while its coefficients fail

Try `gcdx(0x02, 0x03, Int16(87))` on Julia 1.14.0-rc2.
The gcd is 1. The three signed 16-bit coefficients are 255, 1 and 0.
Their sum weighted by the inputs is 513, even in Julia's own arithmetic.
Promote the three inputs together before calling and the coefficients
become −1, 1 and 0. This time the sum is 1.

The documentation in `base/intfuncs.jl` warns that unsigned coefficients
may rely on modular arithmetic. In the first pair, 255 represents −1
modulo 256. The recursive call combines this pair with the wider third
input. Once widened, 255 and −1 differ even modulo 65536.
The [two-argument Int64 theorem](../prove-base/antt/src/Gcdx.antt)
does not cover this call.

[The sweep](cases.jl) pairs every two bytes from 1 through 31 with
each of 1, 7, 87 and 255 as Int16. The gcd agrees with a big integer
calculation throughout. The coefficient equation fails for 2,852 of
3,844 triples in exact arithmetic. Only 2,828 fail with machine
arithmetic. For inputs 8, 12 and 255 the sum 131073 wraps to 1.

Promoting first passes every comparison here. This finite check cannot
establish a general repair or a failure rate for other inputs.

From the repository root use Bun and set JULIA_RC2 to the absolute
path of Julia 1.14.0-rc2 on x86-64 Linux.

```sh
nice -n 19 bun docs/frontier/rfc02/mixed-coefficients/check.ts
```
