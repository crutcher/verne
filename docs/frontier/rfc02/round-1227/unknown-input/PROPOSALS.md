# Round three proposals

The command for these observations is `docs/frontier/rfc02/round-1227/unknown-input/round3/run.sh`.
Proof files are in `docs/frontier/rfc02/round-1227/unknown-input/round3/src`. The previous list follows
unchanged. Its first issue is already tracked as #3174 (*read*,
`unknown-base/README.md:63`, at `0837c2900`).

## 1. Make array comparisons follow the returned reference

```julia
digits(7)   # [7]
digits(37)  # [7, 3]
```

*Proved.* In separate runs of the same image the entire ending of
these two calls is equal. The backing cells differ (`Wall.same_ending`,
`one`, `two`). Allocation names are local to a run. Comparing
endings alone would certify the wrong observation. The current check
assumes an offset of zero and reads the full memory.

*Guess.* Start with a checked observer for a dense Int64 vector.
Compare only its logical elements, respecting offset and length.
Require the two cases above to differ, and two equal vectors with
different spare capacity to agree. Stop extending the observer if
running Julia's own indexing method in the image is simpler to verify.

## 2. Generate the proof between two decisions in a Julia call

*Proved.* `Scan.six` finds all six sites used in `Floor.antt`.
`Table.table` exposes the guards for entire arithmetic families.
There is still a hand-written proof between sites. In particular,
searching only for two runs with different answers misses checks
that are always true on arrival (`Collapse.safe`, `allowed`).

*Guess.* Generate the interval lengths and calls to `Lookup.certify`
from the scan. Keep conversion against the original move as the test.
First reproduce `fldmod1`, then try a fresh rounding mode without
editing the generator. Stop if each new caller still needs its own
continuation. A new intrinsic family may legitimately need one.

## 3. Budget a test by what its callees do

*Ran.* `isnegative` and `digits` each have three lowered statements.
The exporter's toy took 6 moves on `isnegative(1)` and 3,734 on
`digits(37)`. Even `digits(0)` took 2,832. These counts measure one
interpreter, and the method-size filter sees none of that variation.

*Guess.* Keep the blind sample intact. In a separate scheduling pass,
record toy steps on a few fixed probes, then start the predicted long
checks first. Compare elapsed time on the same draws with the same
worker count against ordering by statement count. Drop the extra
work if the slowest batch does not improve after paying for probing.

---

# Issues to file, best first

## 1. The Julia exporter can compare two different calls and report agreement

```julia
const lamp = Ref(false)
flip() = (lamp[] = !lamp[])
```

*Ran.* Run `docs/frontier/rfc02/round-1227/unknown-input/round2/run.sh --with-flip`. Native calls give
`(true, false)`. The single-call exporter says rc1 answered false
and the toy agreed. Its API reports “the toy answers true, and rc1
answers false” with an empty rejection reason. *Proved.*
`flip/Proof.antt` runs that exported image and gets **true**.

*Read.* In the pinned definition, `tools/export.jl:726–737` runs the
toy first, then native Julia on the changed global. The check at
871–879 compares snapshots around the **pair**. Two writes cancel.
The native answers repeat. Lines 1204–1216 ignore the disagreement
note and print agreement. This can make a correct first call look
wrong.

*Guess.* First report the note, and snapshot between executions too.
Reject a changed input world until both calls can start from independent
copies. Close when this case is rejected explicitly or compared from
false on both sides with two true results. Keep a pure control.

## 2. Let a primitive expose a decision before it writes a result

*Proved.* `Save.correct` handles any continuation once there is a
statement value to split on. *Read.* Integer division chooses between
a return and an exception inside `src/Intrinsics.antt:89–92`. There is
no saved statement value for that choice. The same problem occurs
before a memory copy at `src/Calls.antt:123–124`.

*Guess.* Start with a single optional split at the quotient guard.
Prove that choosing the real arm recovers the exact old operation.
Try exporting `div(1, x)` with unknown Int64 divisor. Require a saved
zero test, error and quotient, with a whole-state certificate. Stop if
each caller needs a new proof or the old step must change throughout.

## 3. Can a debugger store a run as one example and a few changed cells?

*Proved.* `Whole.whole` recovers an entire final state from two
templates. The successful path updates six places. *Read.* Finishing
sets `over` and leaves the old frame in place (`src/Step.antt:298`).
The normal host cannot see those cells (`src/Meaning.antt:43–58`).
A debugger can.

*Guess.* Compare snapshots at matching stops in three runs. Infer
candidate edits, then check the resulting state on open input by
reduction. Start before the return, where the frame is still live.
Drop the idea if checking or storing the edits costs as much as
replaying from the last snapshot, or the heap needs a new identity
scheme for each program.
