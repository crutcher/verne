# How fast is the proved evaluator?

**Ran** the [move sum](../own/README.md#final-comparison) to check the
one-hour target. The historical 1,163 programs take **56,941,442 moves**.
At 1 ms each that needs 15.8 core-hours, or 2.64 hours on six ideal cores.

**Ran** [paired passes](TOGETHER.tsv) over 851 moves. Median CPU time fell
from **11,833 to 752 µs per move** (15.7×). Elapsed time fell from 20,643
to 1,678 µs. That includes loading, observations, printing and teardown.
On [nine longer prefixes](LONG_FINAL.tsv) final CPU time was 1,212 µs.
The two halves below show the earlier [stage timings](TIMINGS.tsv) and
[one program per family](FAMILIES.tsv), in CPU µs per move. Each takes
three passes through 100 moves or the end. Machine load varied.

| Change, cumulative | Ticks | CPU µs/move | Family | Before | After |
|---|---:|---:|---|---:|---:|
| [Port](BEFORE.tsv) | 825,899,894 | 17,485 | Subtyping | 8,085 | 638 |
| List index | 601,358,839 | 13,561 | Field types | 8,200 | 600 |
| Map lookup | 488,380,087 | 11,539 | Division | 10,357 | 714 |
| Event searches | 265,555,307 | 6,745 | No method | 8,673 | 510 |
| Names and type values | 195,430,911 | 4,383 | Scope | 9,400 | 500 |
| Method rejection | 104,974,867 | 3,079 | Strings | 16,000 | 800 |
| Replay and shortlist | 88,182,630 | 2,914 | Ambiguity | 25,300 | 1,000 |
| Supertype replay | 43,822,308 | 1,246 | Documentation | 15,200 | 700 |
| Singleton dispatch | 37,729,308 | 1,445 | Arrays | 24,500 | 1,100 |
| [Through effect binding](AFTER.tsv) | 17,763,653 | 764 | Blocks | 33,700 | 1,300 |

**Proved** in [one-evaluator](../../docs/frontier/rfc02/one-evaluator)
at `528616b32`. The cache-disabled check admitted 5,617 declarations.
`terms/src/Fast.antt` handles any continuation. Refusal runs the original
term. `machine/src/Cache.antt` justifies reuse and its fuel charge.
`src/lib.rt` and `prefix/src/lib.rt` implement the model. **Read**
`gen/Talk.antt:133–137,169–173`. The statements and
[Report](../../docs/frontier/rfc02/stackless/basis/src/Prefix.antt#L33)
are unchanged. Only a field projection changed at lines 161–162, in
port `243353335`. Loading the matching code, state and input log is assumed.

**Ran** rc1 twice on all inputs. Whole runs continue. The first 509
completions across builds all agree with the unproved evaluator on
moves, ending and both streams. Four differ from direct rc1. C142, C144
and C188 have warnings only in rc1. U005 prints an extra `checked` in both
evaluators. **Read** [C177](../../docs/frontier/rfc02/yardstick/table-repaired.tsv#L177).
The exception fields differ but the visible type agrees. The comparison
uses status and exception name and strips the uncaught error diagnostic.

**Ran** separate instruments. One native costs one tick. The [top twenty](TOP.tsv)
now start with binding (5.9%) and subtyping (5.9%). All native calls together
took [2.6%](CALLS.tsv) of measured elapsed time, [4.6%](CALLS_LONG.tsv) on
longer prefixes. **Guess** that more individual shortcuts will yield less.
The costs are spread out. The [per-stage counts](STAGES.tsv) already total
1,568 local law lines and 143 lines of invariants and measures. The next
large gain likely needs to reduce work common to all calls.
