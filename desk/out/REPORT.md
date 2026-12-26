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
