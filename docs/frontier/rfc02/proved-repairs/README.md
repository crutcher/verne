# Proofs about repairs to Julia's integer and range methods

These are repairs of faults in Julia 1.14.0-rc2, proved for **all** Int64
inputs. The repairs are in a build of ours that isn't public yet, and the
methods they changed are here as data.

A proof can also find what a repair missed. These ranges each contain just
the number 1. The last line throws in 1.14.0-rc1, in rc2 and in the build
below.

```julia
r = 1:typemin(Int64):1
s = 1:2:1
checkbounds(Bool, r, s)  # true
r[s]                    # ArgumentError("step cannot be zero")
```

The overflow guard lets a singleton through. The very next product
wraps to zero, an illegal step. The [slice proof](slice/) says exactly when
that happens for `(y:a:y)[1:b:1]`, for **every** Int64 value y and pair
of nonzero Int64 steps a and b.
It happens if and only if 2⁶⁴ divides the product. Equivalently, the two
steps have at least 64 trailing zero bits between them. A [proposed
patch](singleton/fix.patch) returns those singletons. Its
[proof](singleton/src/Total.antt) covers **every selector** on a
singleton receiver when both are `StepRange{Int64,Int64}`. Empty selectors
give empty ranges. Other invalid indices give BoundsError before the
product is taken. A selector stored as a `StepRangeLen` can still fail.

Where a page says *the previous method*, it means an earlier state of the
repair, which computed the step in Int128, and not a release of Julia.

## What the proofs cover

Each row concerns Julia methods exported as data for [the RFC 02
definition](../definition/). AnTT checks what that definition does on
unknown inputs. The links give the statements, how the old methods were
loaded, and which error details are checked. Here m = −2⁶³. All arguments
in the table are Int64. Arithmetic in the conclusions is mathematical.

| Call | Result |
|---|---|
| [nextpow(2, x)](next/) | Every x. A domain error for x ≤ 0. The least power of two ≥ x through 2⁶². Above that, rc2 returned m. Both repairs throw OverflowError. |
| [Base._gcd(a, b)](gcd/) | Every pair, including zero and m. The old **internal helper** could loop forever or return the wrong sign. The repair terminates with gcd of the magnitudes or OverflowError exactly at (0,m), (m,0), (m,m). |
| [gcd and lcm](fold/) | Every triple. The [rc2 folds](tag/) could throw on the last pair even when the full result fit. Both repairs return the result on the magnitudes when it fits and throw OverflowError otherwise. |
| [prevpow(a, x)](prev/) | The old candidate could wrap, for example at (8, typemax(Int64)). The installed repair still needs a premise about log and floor for a > 2 and x > 0. |
| [Proposed prevpow](integer/) | Every pair, from dispatch. DomainError for x ≤ 0 or a ≤ 1. Otherwise the greatest power of a at most x, with no premise about floating point. |
| [reverse(a:m:b)](reverse/) | Every endpoint pair, including construction. The repair keeps empties and singletons and throws OverflowError for pairs, whose reverse step cannot fit. rc2 made empties into singletons and pairs into empties. |
| [Slice step guard](slice/) | For an Int64 receiver step and a `StepRange{Int64,Int64}` selector with nonzero step, it throws exactly when the signed product overflows and the selector has 2 through 2⁶³−1 elements. The public slicing theorem above covers every singleton receiver with a singleton selector at index 1. |

For the [proposed method](integer/prevpow.jl), let b count the bits of
a−1 for a > 2. Divide the index of the highest set bit of x by b and round
down to k. Then aᵏ ≤ 2^(bk) ≤ x. Starting with that power, we only have
to multiply upwards until a product overflows or exceeds x. This removes
the need to prove an error bound for Julia’s logarithm. At most nine
successful multiplications are needed after that start, followed by one
final checked multiplication. The driver times
both methods on the same inputs. The timings are measurements.

## Rebuild and check

Use a 64-bit Linux host with Bash, Git, GNU coreutils, procps (`ps`),
diffutils, awk, grep, GNU sed, patch and Bun. You also need these two
checkouts and their binaries. The Julia repository must have the repair
history and the `v1.14.0-rc2` tag. A stock release lacks the repairs.

* Julia 1.14.0-rc2.332 at `f749cbccfe3913bcc24a7c57be4dc5479af019fb`
  with history back to rc2 (`ca0c5c992f978e223b91217c95ee1c758f5b1eba`).
* Rattle at `3237c1496bb7566637d2bacf51c67d8c984d4e56` for the AnTT
  libraries and checker. Put `antt` on PATH or set `ANTT` to the executable.

From the root, with `julia_source` and `rattle_source` set to the checkouts,
run

```sh
JULIA_TREE="$julia_source" RATTLE="$rattle_source" bash docs/frontier/rfc02/proved-repairs/run.sh
```

The default Julia executable is `$JULIA_TREE/usr/bin/julia`. Override it
with `JULIA_BIN`. The driver prints a fresh directory under `EVAL_WORK`
or the system temporary directory. It keeps the generated projects there
for inspection. It exports the code again, checks digests, runs native
examples and checks the proofs one at a time with `--no-cache`. For a
shorter edit cycle append `--warm` and optionally project names such as
`integer reverse`. No change to either checkout is needed.

## What to trust

The [exporter](../definition/tools/export.jl) is allowed to read the pinned
development build by adjusting its version check in memory or in scratch.
The definitions of calls, steps, primitives and outcomes are part of
the statement. Execution follows one thread with no outside events.
A finite quiet prefix establishes the ending. The divergence proofs
exclude an ending after any finite number of quiet steps.
[Replay](next/src/Replay.antt) uses concrete calls to suggest branch
choices. Each choice has to follow from the symbolic state. Separate
proofs cover the input domain and loops. [Select](next/src/Select.antt)
uses Replay to choose examples for [nextpow](next/#find-examples-with-replay)
and [reversal](reverse/#what-does-replay-add).
[History](next/#did-we-find-every-history) records the Boolean results
visible to Replay at each move. Every Int64 input matches one of two
such histories on rc2 for `nextpow(2,x)`, and one of three on each
repair. Reversal has four per image, across all 2¹²⁸ endpoint pairs.

Trust the AnTT kernel and its native natural number, character and string
operations. To transfer a result to running Julia also trust extraction,
the match between the build and the exported methods, and the definition's
agreement with Julia. Hashes pin the checked data. They cannot establish
that agreement. Historical comparisons use selected older methods with
the pinned build's supporting code. They do not verify the compiler, a
complete historical runtime, or any method outside the stated inputs.
