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
