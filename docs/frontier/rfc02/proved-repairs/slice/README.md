# Int64 steps in Julia range slicing

At `f749cbccfe3913bcc24a7c57be4dc5479af019fb`, the new guard in
`base/range.jl:1170` tests the signed product and the selector's length.
The [proof of the guard](src/Stepped.antt) follows the exported code.
The [public method](src/Singleton.antt) still fails on a singleton, as 1.14.0-rc1
and rc2 do. Try

```julia
r = 1:typemin(Int64):1
s = 1:2:1
checkbounds(Bool, r, s)  # true
r[s]                    # ArgumentError("step cannot be zero")
```

Both ranges have one element. The guard permits this case. The next
multiplication wraps to zero and the range constructor rejects that step.
The previous state of the repair returned a singleton with an Int128 step
of −2^64. The empty selector `1:2:0` fails in the same way.

## Statements

[Inputs](src/Inputs.antt) gives the Julia values and call states. Numbers
are words in `0 .. 2^64-1`. For instance, `M = 2^63` represents typemin.
The conclusions use `Ends` from [Common](../../unknown-inputs/src/Common.antt).
After finitely many quiet moves, the ending is fixed for every further log.

* [Claims.range_guard](src/Claims.antt) covers every Int64 receiver step
  and every `StepRange{Int64,Int64}` with nonzero step. [Stepped.by_step](src/Stepped.antt)
  also permits an independently supplied second step. The result is an
  uncaught `OverflowError` exactly when the mathematical signed product
  is outside Int64 and the selector has **2 through 2^63-1** elements.
  Otherwise the result is `nothing`. The [product test](../../unknown-inputs/src/BaseProducts.antt)
  uses the sign and the product of the magnitudes. A negative product
  of magnitude 2^63 still fits.
* [Count](src/Count.antt) computes cardinality over naturals, including 2^64.
  It compares signed endpoints to detect emptiness, then divides their
  distance by the magnitude of the step and adds one. The proof handles
  both signs of the step, the intermediate unsigned division and the
  final signed comparison. `Claims.positive_indices` proves that when both
  endpoints are positive Int64 indices, the length condition reduces to
  mathematical cardinality greater than one.
* `Claims.huge` and `Claims.missed` cover `typemin(Int64):2:typemax(Int64)`.
  It has 2^63 entries. Julia's length is typemin, so the helper returns
  `nothing` even for steps typemin and 2. This is a helper example outside
  the legal indices of a one-based StepRange.
* [Guard.by_length and by_stop](src/Guard.antt) cover
  `StepRangeLen{Int64,Int64,Int64,Int64}` and `OneTo{Int64}`.
  [Interval.by_endpoints](src/Interval.antt) covers `UnitRange{Int64}`
  including the canonical empty case. The guard tests these lengths
  in the same way. In public slicing of a StepRange the signed unit ranges
  bypass the guard. `Guard.current_width` and `prior_width` show that the
  new widening predicate always returns false here, where the previous
  predicate returned the signed overflow flag.
* [Singleton.all_singletons and prior_all](src/Singleton.antt) cover
  `(y:a:y)[1:b:1]` for **every Int64 y and every pair of nonzero Int64
  steps**. They include both bounds checks. The new method throws the above ArgumentError
  exactly when 2^64 divides `a*b` and otherwise returns the Int64 singleton
  with the wrapped step. The previous state of the repair always returns the singleton.
  It uses a widened product on signed overflow and an Int64 product otherwise.
  The proof follows both conversions back to Int64 on the wide path.
  Both offsets are zero, so both endpoints round-trip even at the extremes.
  [Product](src/Product.antt) proves that the widened product cannot be zero
  and that a wrapped zero implies signed overflow. [Regression](src/Regression.antt)
  also checks the singleton and empty examples directly.

The public theorems start with two constructed `StepRange{Int64,Int64}`
values. The selector picks index 1, the only valid index of the receiver.
There is no general proof for longer receivers, mixed widths, unsigned
steps, or other Julia builds.

## Replay

Set `JULIA_TREE` to a Julia repository containing the two commits,
`JULIA_BIN` to the executable at the first commit above, `ANTT` to the
checker, `RATTLE` to its source checkout and `EVAL_WORK` to writable
scratch space. Use absolute paths. Run

```sh
CHECK_CACHE=--no-cache ./run.sh
```

An empty `CHECK_CACHE` permits warm checks. The driver leaves the generated
projects and the exported image in a fresh directory under
`$EVAL_WORK/slice`. [inspect.jl](inspect.jl) loads the exact three prior
methods at lines 1157–1199 of `base/range.jl` from the immediate parent
`6acab23bbf5f354eb7fcb8d50fc973cece02105c` into a separate module.
They call the current build's other Base methods. The comparison thus
isolates these methods within one runtime.

The exporter is the [RFC 02 exporter](../../definition/tools/export.jl)
with its include paths and version gate adjusted in memory. The driver
checks calls against native Julia, checks primitive coverage against
[the table](../../definition/table.tsv), and checks the two sources, five
exported statement sequences and entire image against [SHA-256 hashes](hashes).
The native checks include a grid of 196 nonzero step pairs. They support
the link to Julia. The proofs quantify over the exported image on
[the RFC 02 definition](../../definition/), with its native extensions.
The exporter, the association with Julia's compiled build and agreement
of that definition with the runtime remain trust boundaries.

## Finding failures without waiting for a lucky draw

[Threshold.threshold](src/Threshold.antt) proves for every word width
that a product of two nonzero words wraps to zero exactly when their
counts of trailing zeros sum to at least the width. It splits each word
into an odd part and a power of two. [Threshold.by_bits](src/Threshold.antt)
applies the test directly to the exported Int64 slicing call.

Here is a count by hand. Fix the first word to have exactly i trailing
zeros. There are 2^(63−i) such words and 2^i−1 nonzero choices of the
second word divisible by 2^(64−i). Summing their product for i from
0 through 63 gives **62 × 2⁶³ + 1** failing pairs among (2⁶⁴−1)².
This is about one pair in 595 quadrillion. The count is separate from
the machine proof of the threshold.

[boundary.jl](boundary.jl) exhausts the count at widths 2 through 12.
At width 64 it tries every split i and 64−i with i from 1 through 63.
For each split it also checks the neighboring case with one fewer zero.
See [the proposed patch](../singleton/) for a way to avoid the exception.
