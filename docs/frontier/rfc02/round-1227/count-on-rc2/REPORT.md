# Julia 1.14.0-rc2 against untouched inputs

**Ran** one rc2 count. **835 original matches are confirmed. The count is
partial.** Of 1,163 programs, 115 never started and four exports still
need evaluation (D0052, D0086, D0133, D1004). No old answers were used.
**Guess** is the forecast committed in b73fb4405.

| Programs | Guess | Right | Different | Stopped | No image | Evaluation timeout | Pending |
|---|---:|---:|---:|---:|---:|---:|---:|
| [Original 1,163](table.tsv) | 955 | **835** | 15 | 69 | 82 | 43 | 119 |
| Of these, 100 previously unjudged | | 73 | 0 | 5 | 0 | 22 | 0 |
| [Fresh 200](fresh200.tsv) | 142 | **134** | 6 | 32 | 27 | 1 | 0 |

**Ran** [counts for every reason](./blockers.tsv). Regex prevented
48 original exports and runtime lowering prevented 24. The leading stops
were `ios_file` (12) and `jl_module_public_p` (11). Of the hundred, two
stopped reading C bytes and one each on a missing Tuple name,
`jl_types_struct_equiv` and `jl_matching_methods`. Even if all 119 pending
and 43 evaluation timeouts matched, the original total would be 997,
below 1,000 with these other outcomes fixed.

**Ran** both streams and endings against two untouched runs. Original
differences were 13 on stdout and two on stderr. They include [seven
intentional and two address cases](./exceptions.tsv), all excluded.
Ten passed the wrapper check. Eight of the nine prior outliers
differed again. C188 was unstarted. C177 matched on TypeError
despite the wrapper mismatch. All 969 successes matched the program
bytes even before path normalization.

**Ran** the [draw](./draw.tsv). Fresh matches were 27/39 conformance
scripts and 107/161 manual sessions, below 172 overall. Five of six stdout
differences passed the wrapper check. The manual uses rc1 text because
the archive already used Base docstrings. Fresh means outside the 1,241
archived inputs. After the original run began but before any fresh input
ran, I replaced six comment-only copies and one spacing-only copy with the
next ranks under the same seed (8d19495b1).

**Ran** [timed commands](./README.md#dispatch-history-for-the-timed-count)
through 23:05:30 UTC. To repeat without the deadline use an empty
EVAL_WORK and prefix each command with `nice -n 19`.

```sh
bazel build --jobs=3 --override_module=rattle=/opt/rattle/rattle //docs/frontier/rfc02/evaluator:evaluator_unproved
bun docs/frontier/rfc02/round-1227/count-on-rc2/corpus.ts
bun docs/frontier/rfc02/round-1227/count-on-rc2/run.ts 14
bun docs/frontier/rfc02/round-1227/count-on-rc2/score.ts --publish
bun docs/frontier/rfc02/round-1227/count-on-rc2/verify.ts --publish
```

**Read** definition/src/Meaning.antt:43–59 and yardstick/yardstick.py:533–540.
The rule (5bf4bddbd) keeps warnings, normalizes paths and checks exit status
and uncaught type (separate include probe), excluding Julia's final diagnostic
and traceback. Isolated exports, 20 million moves, 600 s per evaluation.
Julia used `-O1 --startup-file=no --threads=1 -C x86-64`. The exporter and
evaluator of definition `1b266524c246` are unproved.
