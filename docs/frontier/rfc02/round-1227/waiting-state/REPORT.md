# Stop the driver and the program together

**Proved.** More fuel changes a non-cut ending in the boot loader. One
move gives `stops (impossible "unexpected host request")`. Eight moves
return 37. Same program, same replies. **Ran.** The prompt’s example
prints **42, false, false** on rc1 and rc2. The old view loses its value too.

**Guess.** Keep Julia’s `State`. Alongside it, keep the driver’s position
in the schedule and replies, and a count of moves. **Commit the move,
any answered request and the cursor advance together.** A cut commits
none of them. A throw takes a move and keeps its writes. Never roll back
a whole task to resume a caller.

## Where the loader loses its place

**Proved** in [Loader.antt](./src/Loader.antt) through the unchanged
`cold.Loader.load`. A hand-built form writes A, writes B, loads file f
and returns its value. Each write takes a request and an answer.

| Fuel | What the loader hands back |
|---|---|
| 1 | An impossible stop. The task record still waits for A. |
| 6 | The file just returned. The whole result, heap included, is identical for **any** two literals returned by this file. |
| 8 | A file returning 37 gives 37. One returning 38 gives 38. |

**Read.** Paths start at `docs/frontier/rfc02/`. With no fuel left,
`answer` does nothing. Yet `exchange` advances and compares B with A.
At six, `included` restores the saved task map, clears the ending and
drops the reply (`boot-load/Loader.antt:131–158,362–395`). The result
alone cannot resume both runs.

**Proved.** A second hand-built test follows the four replies used for
a split include (`boot-load/generate.ts:194–209`, **read**). Three moves
per form give the same false stop. Nine suffice to return 37. These are
tests of the driver. No failure of a captured boot run is claimed.

## One live task and one shared heap

**Ran.** In [task.jl](./task.jl) a worker calls `jl_load_` inside a
catch. The [file](./cleanup.jl) catches its own `rethrow(:inner)`,
grows the vector and suspends inside `finally`. The observer task has an
empty exception stack. It sees `(42, false, false)` and writes 73 through
the old view. Cleanup resumes and sees 73 at slot 8. Slot 2 is still empty.
The file returns a `CodeInfo` object unchanged. The saved catch variable
still holds `:outer`. A bare rethrow now gives `:inner`.

**Read.** Growth copied slot 8 to 1, cleared 8 and redirected only the
first header (rc1 `base/array.jl:1183–1208,1422–1427`,
`base/reshapedarray.jl:22–32`). **Guess.** Leave capacity policy in the
library and fix it for replay. Preserve the order of copies, clears and
header writes. Follow lowered jumps for cleanup. A cut executes no
`finally`. A catchable overflow needs a separate logged interrupt.

**Proved.** On small images, [History.antt](./src/History.antt)
preserves the replacement and original trace across pop and return.
[Files.antt](./src/Files.antt) exposes an ambiguity. When the boot
driver sends a returned code object as `file_result`, the receiver executes
it and returns 37. Sending the file body pushes an ordinary frame on the
calling task and returns the object intact. **Read.** The receiver tests
the value’s type to choose (`definition/src/Calls.antt:119–123,227–238`).
The nearest handler restores scope and world. A pop keeps the oldest
records at the saved depth, including edits to them
(`definition/src/Step.antt:147–166,215–229,290–299`).

## When a segment can be reused

**Proved.** [Budget.antt](./src/Budget.antt) and
[Cost.antt](./src/Cost.antt) use `Step.move`. Fix the start, type judge
and a pure policy that chooses the next thread and input from the public
view and cursor. Count moves and take the longest task stack **after any
move**, including intermediate states. Assume the start fits.

Take a segment produced by this driver. A fresh run gives its exact log
followed by the log from resuming with the remaining fuel **if and only if** both
costs fit. The final cursor agrees too. More room keeps every ending
and preserves the order of answered requests. Their bytes obey the prefix
law for
any fixed rule acting once per exchange. The full run in `Files.antt` costs
eight moves and depth two. Just before and after the call, depth is one.

**Proved.** [Order.antt](./src/Order.antt) starts two threads by hand.
A silent push and an acknowledgement of A touch no conflicting data.
Both orders give identical state and transcript after both moves. At depth
one, answering first with one move records A. Trying the push first with
two moves records nothing. Changing the schedule with the budget can
break even the prefix law.

## First change and a one-day test

**Guess.** Guard `exchange` before consuming a pair. For a preloaded file,
validate the pending module and path, request only code, and let the frame
return any value. Keep host-held references live. Reserve the turn before
irreversible I/O. The proofs exclude device delivery, lowering and collection.

Compare a shortcut with single steps at every cut of the eight-move example,
at depths one and two. Require the same ordered inputs and cursor advance
before using the cost test. Fall back to single steps if the block cannot
fit. A repeated write, a lost file reply or a different next move from the
same saved data and inputs would refute the implementation. If correct
replay needs more history, the proposed state is too small.

**Ran.** All 96 declarations checked without holes. From `docs/frontier/rfc02/round-1227/waiting-state`, the
[reproduction commands](./README.md) use
`nice -n 19 timeout 110s antt check --no-cache -j 2 --process-memory 4GiB src`.
For `v=rc1` and `v=rc2`, run
`OPENBLAS_NUM_THREADS=1 nice -n 19 timeout 30s /opt/julia-1.14.0-$v/bin/julia -O1 --startup-file=no --threads=1 task.jl`
and repeat for `window.jl`.
