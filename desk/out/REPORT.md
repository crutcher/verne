# How fast is the proved evaluator?

**Ran** the [move sum](../own/README.md#final-comparison) to check the
one-hour target. The historical 1,163 programs take **56,941,442 moves**.
At 1 ms each that needs 15.8 core-hours, or 2.64 hours on six ideal cores.

**Ran** [paired passes](TOGETHER.tsv) over 851 moves ([commands](../own/README.md#final-comparison)).
Median CPU time fell from **11,833 to 752 µs per move** (15.7×).
Elapsed time fell from 20,643
to 1,678 µs. That includes loading, observations, printing and teardown.
On [nine longer prefixes](LONG_FINAL.tsv) final CPU time was 1,212 µs.
The two halves below show the earlier [stage timings](TIMINGS.tsv) and
[one program per family](FAMILIES.tsv), in CPU µs per move. Each takes
three passes through 100 moves or the end. Machine load varied. The gain
includes native calls, replay, delayed evaluation and fused instructions.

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

**Ran** the unproved evaluator and two direct rc1 passes on all 1,163.
The [union](ANSWERS.tsv) of 699 historical and 707 fresh image successes has
708 programs. Across [checked builds](CORPUS.tsv), **664 finished**, including
159 on the final version. Together they cover 26,112,170 of 41,307,422 moves (63%).
Shorter programs ran first. [44 timed out](UNFINISHED.tsv).
[All 720 attempts](RUNS.tsv) had time limits.

All 664 agree with the unproved evaluator on moves, ending and
streams. 657 match both direct rc1 runs. Direct rc1 adds soft-scope
warnings in C142, C144 and C188. Stdout differs on closure numbers
(C018), array type (D0109), a weak reference (D0308) and an extra
`checked` (U005).
**Read** the [yardstick rule](../../docs/frontier/rfc02/yardstick/yardstick.py#L533)
and [C177](../../docs/frontier/rfc02/yardstick/table-repaired.tsv#L177).
An exception field differs in C177. Its visible type agrees. The checks
strip the uncaught error diagnostic and compare status and type. Five
names come from the image alone.

**Ran** separate instruments outside the proof. Each native costs one tick
plus any fallback.
The [top twenty](TOP.tsv) start with effect binding and subtyping at 5.9%
each. All native calls took [2.6%](CALLS.tsv) of measured elapsed time,
[4.6%](CALLS_LONG.tsv) on longer prefixes. [The 24 natives](NATIVES.tsv)
cost 1,435 lines of local laws, invariants and measures, including 237
for type equality. **Guess** that further individual shortcuts buy little.
The cost is spread out and gains overlap. **Ran** [every stage](STAGES.tsv).
`Choice.first_in` saved 33 million ticks when introduced.
The final samples never called it.
