# A stackless interpreter for Julia code, proved against the definition

It runs code that Julia itself lowered. A vector of frames and a mode describe the call stack. No Julia call stays on the native stack, so a run can be stopped after any move, stored, and
finished in another process. It's written in Rattle and proved against the [definition](../definition): the contract of `run` in `src/lib.rt` says

> it made `n` moves, at most the budget; the state is what the definition gives after `n` moves; and it says why it stopped: *over*, *budget*, *waiting for an answer*, or
> *not covered*.

The contract names no case that's covered (`basis/src/Prefix.antt`, `Report`). It held when the interpreter refused everything, and doesn't change when it learns more.

The original image covers `f`, `s`, `gcds`, `pairs`, `twice` and `power` of [unknown-inputs](../unknown-inputs) on Int64 arguments, plus the small methods they call.
The second image has a recursive countdown (`depth.jl`). Both have one thread and a fixed heap. The first image grows by appending entries. See [install](../install).
Run `bun lower.ts` here to regenerate the names, dispatch, proofs, checkpoint tags and instruction vectors from `methods.tsv` and the image. Use `--check` to compare them. A build checks the generated code against the image.

For nested loops and calls, start with `first(false, Word::Pairs, Word::Int(4))` or `first(false, Word::Twice, Word::Int(4))`.
The [checkpoint tests](checkpoint/src/tests.rt) save before dispatch and after 100 moves, restore and check the remaining count and result.
For `power`, use `pair(false, Word::Power, Word::Int(3), Word::Int(5))`.
The initial two-argument call has no checkpoint tag. Save after at least one move.
Use the same build to save and restore. Earlier builds do not know the extra tags for these functions.

The interpreter specializes one call used by `power`. An assignment of `x >> 1` on Int64 takes 228 moves,
including type reflection in `reinterpret`. [The shift handler](src/shift.rt) keeps the suspended caller intact.
It checks the operator, operands and world and consumes one quiet move per tick. During the call,
`Mode::Shifting(n)` encodes all the inner frames as the state after `n` moves from this assignment.
The [proof](basis/src/Shift.antt) checks the whole path and shows that it stays live through every pause.
On move 228 the handler writes the shifted word and resumes ordinary execution.
The checkpoint includes the count. The test pauses inside the shift and checks an event and the final return.
This is specialized support for this shift, with no general interpreter for the reflection code.
The demo can resume a checkpoint from inside a shift. If the next pause also lands inside a shift,
it declines a text summary because its physical frame count omits the compressed frames.

The original measurements cover the earlier set of functions.

| | |
|---|---|
| One move | 49 to 62 ns (`s`, `gcds`, `down`) |
| Depth | 1,000,001 frames, 257 bytes each |
| Stopped and taken up again in a new process | at all 301 places of five runs, with the same end |
| Size | 760 lines of Rattle, some 500 of proof and specification |

```sh
nice -n 19 bazel test //docs/frontier/rfc02/stackless/...            # builds with all proofs
demo=bazel-bin/docs/frontier/rfc02/stackless/demo/demo
$demo 1000000 gcds 12 18                                              # budget, function, arguments
$demo 8 save 3 > s.bin && $demo 100 resume < s.bin                    # s(3), split after 8 moves
```

**What isn't proved:** that Julia's code was exported rightly into the image, Rattle's compiler, and that the interpreter gets on: it may refuse a move, and says so.
