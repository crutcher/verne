# Int64 termination and results of Base._gcd

Run `bash run.sh gcd` from the [parent folder](../README.md).
It prints the fresh directory it creates below `$EVAL_WORK/gcd`. Inspect the
materialized project there in `repair/src`. It checks with one worker,
without the AnTT cache, without holes and without an axiom allowance.

## What the statements mean

Both arguments range over natural numbers below 2^64. These numbers give
the bits of two signed Int64s. Let m = −2^63 and p = 2^63 − 1.

* `src/Claim.antt` proves `repair_1f9e9a16c2_8149a007bcd6`. The repaired
  method ends on every pair. It returns the gcd of the two magnitudes.
  When this gcd is 2^63 it throws an OverflowError. The stronger
  `gcd_is` also checks the exception's LazyString parts and heap fields.
  This covers exactly (0, m), (m, 0) and (m, m).
* `src/Tag.antt` proves `tag_ca0c5c992f_534ed4508bc4`. The tag method
  runs forever if the first input is nonzero and the second is zero,
  or if the first is m and the second is neither p nor −p. It returns
  −1 on (m, ±p). On every other pair it returns the gcd's bit pattern.
  Thus (0, 0) returns 0 and (0, m) returns m.
* `src/Compare.antt` proves `compare_1f9e9a16c2_8149a007bcd6_ca0c5c992f_534ed4508bc4`.
  The tag lacks the repaired ending exactly when the first argument is m,
  the pair is (0, m), or the second argument is zero and the first
  nonzero. In every other case both images reach the same ending.

Each claim starts the exported helper as the main call. `Ends` in
`unknown-inputs/src/Common.antt` gives a finite number of quiet moves and
the same ending for any continuation of the log. Divergence says that
every finite number of quiet moves still leaves the ending absent. This
is a property of the RFC 02 machine on the two images. Its scope excludes
other integer widths, the public wrapper, Julia's optimizer and native
execution. We trust the export and AnTT, including its native nat, char
and string extensions.

## Boundaries and reuse

The source of the repair in 1f9e9a16c25f1deb4979e479607202131bcf4f90
matches the method in build f749cbccfe3913bcc24a7c57be4dc5479af019fb.
The second process loads the helper alone from v1.14.0-rc2 at
ca0c5c992f978e223b91217c95ee1c758f5b1eba into that build. This uses
its lowering and callees for the tag source too. The Julia probes only
collect dependencies. They avoid running a known divergent call.

`check.sh` checks both method definitions by SHA256, from the assignment
line through the following empty line. It also checks both complete AnTT
images except the first comment, which contains the Julia version.
A later local rc2 build must match the original `base/intfuncs.jl` and
both image digests of a pinned build. Only the version check changes
in the temporary copy of the RFC 02 exporter.

`prepare.ts` reuses `unknown-inputs/src/BaseInner.antt` for the loop.
Its pure arithmetic function is shared by both machine proofs. The
generated paths use the new entry offsets, local slots and move counts.
Every equality between states is checked again. The zero paths use
`BaseOuter`, and `BaseErrors` supplies the checked message layout.
`Guard` handles the inlined checks and swap. `Claim` adapts `BaseGcd`.
For rc2, `Old` extends the loop postcondition to cover fuel exhaustion.
`Spin` shows the arithmetic cannot exit in either divergent region.
Each full iteration advances 316 moves. `Forever` uses persistence of
terminal states to rule out an earlier ending.
