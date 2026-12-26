# How fast is the proved evaluator?

**Ran** ten programs for up to 100 moves each. Across their 851 moves,
CPU time fell from **17,485 to 987 µs per move**. That is a factor of
17.7. Median elapsed time fell from 26,504 to 2,028 µs per move on this
shared machine. Three passes time the compiled driver including loading,
views, printing and teardown. See the [commands](../own/README.md),
[samples](TIMINGS.tsv), [top twenty](TOP.tsv) and [all stages with proof lines](STAGES.tsv).

| Change, cumulative | Ticks | CPU µs/move | Family | Before | After |
|---|---:|---:|---|---:|---:|
| [Port](BEFORE.tsv) | 825,899,894 | 17,485 | Subtyping | 8,085 | 851 |
| List index | 601,358,839 | 13,561 | Field types | 8,200 | 800 |
| Map lookup | 488,380,087 | 11,539 | Division | 10,357 | 714 |
| Event searches | 265,555,307 | 6,745 | No method | 8,673 | 510 |
| Names and type values | 195,430,911 | 4,383 | Scope | 9,400 | 600 |
| Method rejection | 104,974,867 | 3,079 | Strings | 16,000 | 1,300 |
| Replay and shortlist | 88,182,630 | 2,914 | Ambiguity | 25,300 | 1,200 |
| Supertype replay | 43,822,308 | 1,246 | Documentation | 15,200 | 900 |
| Singleton dispatch | 37,729,308 | 1,445 | Arrays | 24,500 | 1,200 |
| [Closed functions as operands](AFTER.tsv) | 17,913,329 | 987 | Blocks | 33,700 | 1,500 |

On a [paired rerun](PAIRED.tsv), CPU time fell from 12,538 to 964 µs at the earlier `ways` stage, a factor of 13. The right half gives CPU
µs per move for [one prefix per family](FAMILIES.tsv). The tick counter
is separate, outside the proof. A native consumes one transition whatever
work it does. Cache hits skip executed transitions but pay their fuel.

**Proved** in the [evaluator](../../docs/frontier/rfc02/one-evaluator)
at `e11b6febd`. The generated check admitted 5,613 declarations.
`terms/src/Fast.antt` lifts successful native answers through any
continuation. Refusal runs the original term. `machine/src/Cache.antt`
proves the result and cost of reuse. `src/lib.rt` and `prefix/src/lib.rt`
realize these rules. **Read** the diff from the original to port
`243353335`. Only the projection in `gen/Talk.antt:161–162` changed.
The statements at lines 133 and 169 still use the same
[Report](../../docs/frontier/rfc02/stackless/basis/src/Prefix.antt#L33).

**Ran** two direct rc1 passes on all 1,163 inputs. Complete runs continue.
Of the first 472 finished, all agree with the unproved evaluator on moves,
ending and both streams. Four differ from direct rc1. C142, C144 and C188
have soft-scope warnings only in rc1. U005 prints an extra `checked`
in both evaluators and in the wrapped image. **Read** the
[historical table](../../docs/frontier/rfc02/yardstick/table-repaired.tsv#L177)
on C177. The exception fields differ but the observed type agrees.
The comparison checks the exit status, uses the diagnostic or image for the exception
name and excludes Julia's uncaught error diagnostic. The proof assumes
correct loading of the code, state and input log.

**Ran** 16,488 cache hits over the ten prefixes. Effect binding and subtyping now lead.
Indexing declaration kinds left ticks unchanged. On [nine longer prefixes](LONGER.tsv)
CPU cost went from 2,487 to 2,395 µs per move. **Guess** that further
shortcuts have diminishing returns. Even the largest remaining function
owns only 6.7% of these ticks. Allocation and walking shared data can
cost more than dispatch. Short prefixes can understate the cost of a run.
