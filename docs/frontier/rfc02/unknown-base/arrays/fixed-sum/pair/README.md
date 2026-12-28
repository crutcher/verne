# Two child blocks in one loop

`PairSchedule.exact` proves that the sibling schedule gives the bits
of `PlainBits.definition` for both precisions and every length below
2^63. The stronger `schedule` result equates the ordered addition trees
before choosing a precision.

For lengths 1,025 through 2,048 the two children are blocks. Let the
left have m words and the right r. Both banks start from one complete
row. After k joint updates, `invariant` gives each slot of each bank its
own prefix of k+1 words. Since r ≤ m ≤ r+1, the left needs one more row
exactly when m = r+1 and r ends with a 15-word remainder. `left` checks
that adjustment. Each bank folds separately at strides 8, 4, 2, 1.
`lastadd` appends only its own serial remainder. The last addition
keeps the left result first.

Larger inputs split recursively. A single block uses the plain kernel.
The public wrapper handles zero and one directly. Both arithmetic and
NaN behavior here are those of the reference word operations. This
checks the schedule, including the index and tail arithmetic. It does
not certify machine code for the paired Julia loop.

In the assembled fixed-sum AnTT project, check with
`nice -n 19 "$ANTT" check -j 1 --step-limit 400000000 src/PairSchedule.antt`.

`General.exact` is the separate machine entry wrapper. The baseline
uses `Rows.fixed` unchanged. For native code the wrapper follows
`Front.action` and passes the decoded call to a supplied callee. The
contract `General.Certified` requires success, equal reference bits and
an addition at the root on every valid interval of at least two words.
`Installed.finish` then accounts for all permitted arithmetic NaNs and
the returned caller-visible heap. Instantiating this theorem requires
a machine proof for the actual callee.
## The installed paired path

[DualIntel](DualIntel.antt) executes the integer and spill operations
of the two native dispatchers, recording calls with their arguments.
[Dual.exact](Dual.antt) reduces these to three cases. A lone block
uses the ordinary node. Two leaf children use one paired call and two
remainder calls. Larger nodes recurse. The machine joins right to left.

[Both.exact](Both.antt) links that plan with both [tails](../ends/)
and the [two-bank kernel](../united/). In
[FastSum.exact](../FastSum.antt), the instantiation is
`General.exact (Both.execute United.call) (Both.exact United.call United.exact)`.
The baseline entry keeps the original node target. On native, live
capture checks the relocation to `both` before decoding the same
abstract entry call slot. Only the native link uses this paired path.
