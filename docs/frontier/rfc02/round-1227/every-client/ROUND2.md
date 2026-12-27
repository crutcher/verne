# One new statement gives a finite test for rewrites

**With t equality tests across two blocks, at most t + 2 inputs decide
whether they return the same word and print the same words in order.**
*Proved* in [Equivalent](./all/Equivalent.antt#L19). The inputs
come from the code. The bound counts inputs only.

*Proved.* [Reachable.program](./all/Reachable.antt#L30) extends
the earlier fragment with `if x === n`, where `n` is an Int64 literal.
The four operations are wrapping addition, calling `pick` on the slot
or on a Boolean literal, and printing the slot.
Both arms can contain further tests. They share the code after the
`if`. There is one slot, no loop and no method installation.

*Proved.* For every starting word and every block with **at most one print on
each executable path**, [the theorem](./all/Branches.antt#L66)
gives successful translation of the lowered thunk, identical integer
returns and exact stdout bytes. There may be arbitrarily many print sites.
The evaluator emits one write per line. The definition writes the digits
and newline separately. The theorem fixes the overloads, library image,
one thread and a host that accepts full writes. This compares
`eval_ir_in_with` and `drive ours` after client lowering.

## Why so few inputs?

*Proved.* [Paths.points](./all/Paths.antt#L67) works backwards.
Equality singles out at most one incoming word. Keep that exception
and examine the false arm with its continuation. Pull exceptions back
through addition by subtracting modulo 2^64. The specific overload
adds one. The fallback returns 99 for either Boolean, erasing all
later distinctions between inputs.

*Proved.* Outside that list, [every word](./all/Paths.antt#L111)
takes the same branches and executes the same client operations.
[Cover](./all/Cover.antt#L91) adds one representative if needed.
A block with t tests has at most t + 1 client decision traces. Each
records the test literals, decisions and executed client operations.
This makes the one-print check exact. Printed values can still vary.

*Proved.* For a rewrite, combine both exception lists. In the remaining
group each output and return is a constant or the input plus a wrapping
offset. [Two distinct inputs](./all/Shift.antt#L80) distinguish
those cases. If fewer remain, cover them all. [Audit](./all/Audit.antt#L58)
checks the original's print limit and equality together. Success
validates both blocks on both specifications for all inputs. Failure
supplies a word with too many prints or differing client results.

*Ran.* `nice -n 19 bash docs/frontier/rfc02/round-1227/every-client/all/check.sh --example` checks
[this rewrite](./all/Example.antt). Two tests identify the same
input because incrementing the word for −1 gives zero.

```julia
if x === -1
    println(x)
end
x = pick(x)
if x === 0
    x = pick(true)
else
    println(x)
end
```

The structural bound is two prints. The exact check allows the block
and accepts one test instead. When the input is −1, print and reset
to 99. Otherwise increment and print. The sample list contains
0, 1 and three copies of −1. Comparing addition of 99 with constant
99 returns the distinguishing input 1.

## What the machines need

*Proved.* [Link](./all/Link.antt) proves the shared continuation
once for every incoming word. The evaluator admits either type store.
Earlier SSA values may differ. Their array must be as long as the
code. The guard writes a Boolean for the next instruction. The
definition threads the heap and remaining print proof through the join.
Both budgets allow for the costlier arm.
[Translation](./all/translation.inc) proves the guard reference and
both jump labels survive the real statement translator.

*Proved.* [Every.println](./all/Every.antt#L20) already covers
`string` for every Int64 on the initial heap. The finite equality check
allows any print count in the client model. Repeated printing on the
machines still needs heap certificates. *Read.* Allocation advances
a per-task counter (`definition/src/Verbs.antt` lines 180–187).
*Guess.* Prove that shifting fresh object numbers preserves printing.

*Ran.* In the [signed comparison example](PROPOSALS.md#find-a-replacement-for-path-enumeration-before-adding-signed-comparisons)
on Julia rc1, two tests yielded all four pairs of decisions.
The t + 1 argument relies on equality.

*Ran.* With the [same image and limits](./all/FLOW.md), AnTT
checked 1,939 declarations in 38 modules in 90.32 seconds. All 469
dependency modules were elaborated afresh. Zero holes or rejections.

```sh
nice -n 19 bash docs/frontier/rfc02/round-1227/every-client/all/check.sh
```
