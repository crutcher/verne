# Path history

`remember(old, tag, x)` puts the new snapshot first. It discards every
old snapshot with that tag. All other entries keep their relative order.
The contract uses [trim](specs/Lib.antt), the operation in
[Replay.drop](../../Replay.antt) with natural number tags.

The loop writes survivors into the input vector. It keeps one pending
entry so that the next write never clobbers an unread entry. At every
step the written prefix, the pending entry and the trimmed unread suffix
together give the required answer. The last push can grow the vector when
a new tag arrives and there is no spare capacity.

The proof checks the contents, termination and absence of panics. It
does not cover allocation costs or the choice of tags by a caller.

[The check in the folder above](../README.md#check-it) builds this library and its proofs, in a copy
of the Verne tree that they are pinned to.
