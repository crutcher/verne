# Work worth filing after the conditional proof

## Recognize a block in lowered Julia code

[Audit](./all/Audit.antt) accepts two structured blocks. A successful
comparison validates the replacement for all inputs on both specifications.
The checker cannot yet recover either syntax
tree from optimizer input.

Start with [the two tests that see the same input](./all/Example.antt).
Recognize a comparison, a conditional jump and two arms ending at a shared
cursor. Reject jumps into the middle or any other use of the guard's
SSA value. Preserve the exact literal bits and global bindings. Check that
emitting the recovered block gives back the input instructions, modulo
an explicit relocation of labels. Return the first unsupported instruction
on failure.

Close when a pass can remove the second test from the actual lowered
client and justify the change without a hand-supplied block. Ask it
also to compare adding 99 with calling the fallback. It should show
the difference at input 1.

## Separate an extra print from a changed result

[Audit.witness](./all/Audit.antt#L65) gives a word that exposes
at least one of these problems. The current result is a position and
a word. Even a block compared with itself can fail the joint check
when it prints twice. A tool that called this a bad rewrite would be
misleading.

Start by showing both computed results and the original print count.
Give each problem a separate flag. Include the client branch decisions
and source locations when available. Close when a two-print identity,
a change in the returned value alone, a change in output alone and a
case with both problems have distinct, checked explanations.

## Let the integer printer allocate again

[Every.println](./all/Every.antt) works for all words on the
initial heap. [Branches.with_lines](./all/Branches.antt#L79) can
already use additional print proofs. The next allocation has a new
object number even if the old objects are unreachable.

Start with `definition/src/Collect.antt` lines 24–35 and 145–149.
Its `nobody_sees` can hide dropped objects for a computation that passes
`careful`. It leaves the allocation counter in place. Check first where
the actual print segment passes that test. At each fresh access use the
map laws beginning at `Maps.antt` line 169 to account for the changed
key. Stop and refine the relation if a published address becomes visible.

Close when a print preserves the same heap invariant it requires. Then
construct the next certificate by induction on the words. The equality
checker already compares arbitrary sequences of printed words.

## Find a replacement for path enumeration before adding signed comparisons

An equality test can isolate only one word from a group following the
same operations. Two signed comparisons can already give four decision
traces. This example uses two successive tests with a join.

```sh
nice -n 19 julia -O1 --startup-file=no --threads=1 -C x86-64 -e '
function decisions(x)
    a = x < 0
    if a
        x += 2^62
    else
        x -= 2^62
    end
    return (a, x < 0)
end
println(decisions.((typemin(Int64), -1, 0, 2^62)))
'
```

Use Julia rc1. Each arm of the first test reaches the same interval.
The second test divides it again. Keeping the three-input limit here would
miss a decision trace.

First represent incoming words as signed intervals with wrapping
offsets. Split at the comparison and at wraparound. At a join, merge
states only when the remaining observations permit it. Close when the
checker covers all four cases above, gives a coverage proof for each
accepted block and explicitly reports a resource limit if it cannot
finish.

The [first round's proposals](PROPOSALS-round1.md) include the duplicate
method removal, exporter coverage and method installation.
