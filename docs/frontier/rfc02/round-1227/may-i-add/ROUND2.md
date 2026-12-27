# One type, one world, all four answers

*Ran.* In a **single expression**, four functions with identical bodies
returned all four possible answers to the same two questions about the
same type. All four reported the same property value. The world counter
stayed fixed throughout the calls on Julia 1.14.0-rc1 and rc2.

| `FLAGS` at first call | Final property | Final `isbitstype` | Final `isprimitivetype` |
|---|---|---|---|
| 0x036a | 0x036a | true | false |
| 0x0080 | 0x036a | false | true |
| 0x0000 | 0x036a | false | false |
| 0x0088 | 0x036a | true | true |

*Ran.* I took `X41654 <: Ref{X41654}` and its assertion from Julia's
tests. I added one method for that type. Its `:flags` property reads a
mutable `UInt16` global. I varied that word between first calls and
restored the actual field value before asking all four again. Each
compiled caller repeated its first pair. With `--compile=min` all four
ended at **true, false**. Copies of the two bodies without the effect
declarations also gave that pair under normal compilation. Changing
0x036a to 0x0008 preserved both answers in both modes.

*Read.* The [earlier survey] found
lost effects and errors in the property tests. The stale values are new
to that survey. Both predicates assert
consistency through `@_total_meta` (rc2 `test/core.jl:8267–8269`, `base/runtime_internals.jl:897–903,929`,
`base/essentials.jl:195–208`). Stale here means different from the
lowered program. Julia warns of undefined behaviour for false marks
(`base/expr.jl:604–615,637–660`). Whether Julia permits such type
properties remains open.

## What can the compiler keep?

*Proved* in [137 lines](./round2/src/Lib.antt). I used RFC 02's own
dispatcher and step on the exported rc1 Base bodies (*read*
`definition/src/PushImage.antt:4392–4424,4775–4800`). I transcribed
the test type and property method by hand. Both original answers check.
After the winning method changes, **every** word and **any** list of
statements on the untaken branch still give two normal returns within
48 steps each. At every step, the heap, definitions and other state
outside task execution and the ending stay fixed. No task requests
outside help (`beforeQuiet`, `afterQuiet`).

*Proved.* A proposed Boolean is correct **if and only if** it equals
bit 3 for `isbitstype` or bit 7 for `isprimitivetype`, counting from
zero (`reuseBits`, `reusePrimitive`). Fourteen bits can change freely.
This covers separate single-thread runs in this image, with the specific
read on the taken path. It gives no permission to skip an unknown method
just because it returns the same word.

## A surprise in digits! — methods that never run

*Ran.* [Before testing](./KILL.md) I ruled out guards that let through
an error or effect, or execute the callback to establish safety. A helper
who had not seen my argument suggested attacking absence. On Julia's test
type `E = EvenInteger{Int8}`, I added methods for its true upper and lower
bounds in both orders. `digits!(E[], 0; base=128)` returned its input
with neither method or either alone. With both it threw `ArgumentError`.
A third method made lower-bound lookup **ambiguous**. The call succeeded
again. Base 127 always worked. Separately, writing 12 in base ten into
two even zeros left `[2, 0]` when conversion of the odd digit threw.

*Read.* The size check precedes the empty check. It asks if `typemin`
applies but never calls it. Ambiguity makes that test false
(rc2 `base/intfuncs.jl:1219,1249–1267`, `test/testhelpers/EvenIntegers.jl:9–16,24–29`,
`definition/src/Calls.antt:282–285,449–451`).

*Guess.* Round one puts too much faith in a loader. Tracking the methods
called last time misses a new branch in `digits!`. Even rechecking every
method lookup misses a write to `FLAGS`.
Build an optimizer that can **erase either unused predicate** yet refuse
to cache either used result. Prove quiet termination first. Emit a load and
one bit test at the original read. Record negative applicability answers
alongside dispatch choices. If a proof fails, keep the call.

*Ran.* `nice -n 19 taskset -c 19 bun docs/frontier/rfc02/round-1227/may-i-add/round2/run.ts` checks 24
declarations without holes or cache and runs both releases.
[Reproduction notes](./round2/README.md).
