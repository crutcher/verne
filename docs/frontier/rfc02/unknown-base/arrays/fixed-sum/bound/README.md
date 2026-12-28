# How far from the exact sum?

For n < 2⁶³ take any nonnegative d ≤ 53 with n ≤ 1024 · 2ᵈ.
Let M be the exact sum of absolute values and h = 67 + d. Provided the
result is finite, its absolute error is at most

| Theorem | Bound |
|---|---|
| `FixedBound.bound` (Float64) | h M / (2⁵³ − 1076) |
| `Fixed32.bound` (Float32) | h M / (2²⁴ − 120) |

Each theorem also accepts an input guard in place of a finite output.
It requires finite inputs and M enlarged by H M / (2ᵖ − H) at most the
largest finite value. The pair (p, H) is (53, 1076) or (24, 120).
In both precisions `all` takes that guard and gives h = 120 for every
length. Without either condition only the structural statements apply.

`FixedRows` puts rational weights on positions. The join splits one
row into even and odd positions recursively. Advancing every column by
one word adds exactly one row of weights. Only these weights commute.
`FixedError` removes the trace language's unused padding constructor
and keeps both evaluations. `FixedBound.plan` gives a single tree with
the required midpoint cuts and height for both precisions. Within each
block, 64 rows need 63 additions and four join levels. A nonempty tail
costs one more level but leaves at most 63 full rows. A tail alone needs
at most fourteen additions. The bound is a ceiling, not the exact height
at every length.

`FixedBound.allowed` embeds the Float64 result in the earlier order
class for all inputs. The numerical part reuses its error theorem.
`Step32`, `Account32` and `Error32` specialize the same proofs to
binary32, its subnormal unit and the smaller maximum height. These
modules reason about the specified tree, without inspecting code bytes.

From the assembled fixed-sum AnTT project, check both precisions with

```sh
nice -n 19 "$ANTT" check -j 1 --step-limit 400000000 --memory-limit 2GiB --process-memory 3GiB src/Fixed32.antt
```
