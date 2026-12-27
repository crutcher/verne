# One theorem for every client of a fixed overload

**Yes, from lowered code, with at most one print anywhere.** *Proved*
in [Every.program](./all/Every.antt#L52) and
[Both.Agrees](./all/Both.antt#L44). Initialize one slot with any
Int64. Execute any finite list of these instructions. Return the slot.

```julia
x = pick(x)       # Int64 method, adds one
x = pick(b)       # Boolean literal, fallback returns 99
x = x + n         # Int64 literal
println(x)
```

*Proved.* The [ported translator](./all/translation.inc) accepts
every such thunk. Both specifications finish with the same integer and
exact stdout bytes. Addition wraps. The evaluator emits one write per
line. The definition uses its own judge, one thread and a host accepting
both writes, digits then newline. No other events occur.
[Ready engines](./all/Both.antt#L70) agree on the conversation
and normal ending. Their public view erases the return value.

*Guess.* The smallest useful composition feeds
`pick(true)` into `pick`. The fallback changes the type store
and returns an integer that selects the specific method. User calls
never nest here. Base makes its own calls.

## The contracts that make induction work

*Proved.* Induct separately on the same remaining instructions.
Carry the current slot word and a cursor into the full code. Let the
earlier SSA values vary. Both inductions compute [the same result and
list of printed words](./all/Client.antt). Compare bytes only
after proving the exact event lists.

*Proved.* [Evaluator](./all/Evaluator.antt) starts at
`eval_ir_in_with` after installing [calls.jl](./calls.jl).
Steps expose process, slot, control and trace. They preserve
arbitrary foreign state. Two type stores suffice. The first Boolean
call grows 124 entries to 125. Fuel is the list length plus five and
any slack. [Both.methods](./all/Both.antt#L83) checks entry
itself. Code numbers 38 and 39 correspond to method objects 3 and
221 with empty static arguments, even when both bodies return 99.

*Proved.* [Definition](./all/Definition.antt) starts in a top-level
frame. Each segment restores the caller, world and destination. Return
fetches the caller's instruction again. Silent calls preserve any heap.
[Bound.limit](./all/Bound.antt#L27) computes the budget from the
instructions alone. Allow two moves for initialization and return,
seven per increment, two per fallback, four per addition and 8,646 per print.

*Proved.* [The decimal proof](./all/digits/Spell.antt) recovers
the whole state on return from `string`, including an empty vector from
keyword handling. [Stream](./all/digits/Stream.antt) checks 781
further moves, including the second read of the bytes on host reply.

*Ran.* With the original probes, `nice -n 19 bash docs/frontier/rfc02/round-1227/every-client/all/check.sh --narrow`
gives a MethodError inside `string(0)` for `rem(UInt64(0), UInt8(10))`.
*Read.* See that run's `CallsImage.antt` lines 2722, 2725, 2763, 2845
and 2850. [The check](./all/check.sh#L19) adds nine probes on the definition
side only. [Hashing](./all/check.sh#L35) ignores checkout paths in two comments.
*Ran.* The old `nice -n 19 bash docs/frontier/rfc02/round-1227/every-client/check.sh` stopped at both
image digests.

## A method added between calls

*Proved.* [Worlds](./all/Worlds.antt) checks lookup separately.
With types fixed, appending later entries preserves every evaluator
lookup at the old age in the second store and the four top-level
queries in this image. At refreshed ages a new Boolean overload wins,
then its replacement wins. The evaluator advances one world per
addition. The supplied definition history counts a removal too.
Crossed signatures `(Int64,Any)` and `(Any,Int64)` give
ambiguity on two integers. [Replacement.again](./all/Replacement.antt#L21)
isolates a redundant removal at the third definition of the same
signature. This alone does not imply a wrong winner.

*Read.* [Translate] expects body
zero and refuses an existing generic at line 195. The evaluator offsets
bodies by the prior count (`512cc8b03`, `crates/verne/lower/specs/RunWith.antt`
lines 44–54). Both refresh at `latestworld` (`eval/specs/EvalIr.antt`
line 1293 and `definition/src/Step.antt` line 186).
*Guess.* Relate visible winners, static arguments, relocated bodies
and errors at corresponding ages before extending execution.

## Next step

*Proved.* [Both.all](./all/Both.antt#L65) handles any number of
prints given certificates for the ordered words alone. Each certificate
restores any caller and supplies the heap for the next print.
*Guess.* Prove that printing still works with earlier unreachable
allocations to lift the one-print limit.

*Ran.* The [command below](./all/README.md) checked 1,762
declarations in 25 modules with zero holes or rejections. AnTT
elaborated all 469 dependency modules afresh in the same 73.63-second
check. Client parsing and lowering, type generation, export, the executable
and fidelity to Julia remain outside the theorem.

```sh
nice -n 19 bash docs/frontier/rfc02/round-1227/every-client/all/check.sh
```
