# Machine words for a compiled loop

The loop compiler keeps each Julia Int64 in a Rattle `u64`. The bits are the
same. The sign matters for comparison, division, remainder and right shift.
The contracts use [Verne's Int64 definitions](../../../../../../crates/verne/base/specs/Int64.antt)
and the equality tests in [the path generator](../../certify.ts).

[The check in the folder above](../README.md#check-it) builds this library and its proofs, in a copy
of the Verne tree that they are pinned to.

These functions do arithmetic on words already taken from the evaluator.
They have no access to method dispatch, the loop state or the remaining fuel.
The caller must justify the chosen operation and the next state.

## Division

`quot(x, y)` returns zero when `no_quotient(x, y)` holds. The two possible
causes are a zero divisor and the least signed word divided by -1.
`rem(x, y)` returns zero on a zero divisor. These are placeholders.
On these paths the caller must leave the loop at the failing operation
so the evaluator can raise `DivideError`. A remainder by -1 is valid and
always zero. Rattle's signed `wrapping_rem` handles that divisor before
executing a machine remainder, even for the least signed word.

[Division.antt](proofs/Division.antt) splits on the signs of the operands.
It connects Rattle's signed quotient and remainder, cast back to words,
to Verne's formulas over magnitudes. This includes results of magnitude
zero, which have just one word regardless of the computed sign.
