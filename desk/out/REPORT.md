# Speed of the complete evaluator

**Proved** at `243353335`. The new state puts the ending tenth. The
updated `prefix/src/lib.rt` and `gen/Talk.antt` agree on its position.
The generated step includes `publish` and `placed`. The fresh AnTT check
accepted all 5,537 declarations. The prefix test passed.

**Ran** the [ten-program measurement](../own/README.md). Across 851
moves the [baseline](BEFORE.tsv) costs 825,899,894 ticks including views.
List indexing takes 224,727,920. The next three are map lookup, method
queries and global lookup. [Times](before.json) use the regular driver.
Native and full corpus measurements are pending.

**Proved** the trial rule in `terms/src/Fast.antt` and list indexing
in `terms/src/Index.antt`, `src/lib.rt` and `proofs/Invariants.antt`.
**Ran** the same commands with stage `nth`. The 851 moves take
601,358,839 ticks and 14,167 µs per move, down from 19,261 µs.
The updated prefix test includes an index of 2^64 and a fallback.
