# One evaluator for the definition of Julia

**Proved.** Yes for partial correctness. In `docs/frontier/rfc02/one-evaluator`
(`D`), [Talk.complete](../../docs/frontier/rfc02/one-evaluator/gen/Talk.antt)
starts from the two equations of `prefix::record`. For state `s`, log `l`,
move budget `b` and fuel per term call, it gives

```
(z, (n, some (r, w))) ≡ drive step see (schedule l) fallback fuel b 0 (encodeState s) →
ws ≡ recorded step see (schedule l) fallback fuel b 0 (encodeState s) [] →
(t : State) × S t z × Report s l b t (n, r) × (decode w ≡ view t) ×
((out : Bool) → stream out (replies reader l 0 ws) ≡ stream out (talk ours (prefix l n) s))
```

**Proved** in `src/lib.rt` and `prefix/src/lib.rt` for the machine and loop.
`Talk.missing` gives the same Report and streams without a last view.
`prefix/model/src/Explain.antt` identifies the failed call. `Perform0.eqVerbs_perform`,
`Settled0.eqStep_settled`, `Whole.eqWhole : mean whole tt ≡ move ours` and
`View0.eqMeaning_view` cover the full definition step, including method choice.

**Read** [README lines 9–60](../../docs/frontier/rfc02/one-evaluator/README.md#the-design-in-one-page).
Trust AnTT, its native naturals, characters and strings, Rattle verification,
libraries, compiler and runtime. Start after loading these particular trees.
Cached extraction, image and log selection, wire conversion and byte display
are outside the proof. Streams are lists of naturals. The host checks byte
range. **Read** `definition/src/Meaning.antt:43–73`. A return hides its value.

**Ran** [the README commands](../../docs/frontier/rfc02/one-evaluator/README.md#build-and-try-it).
Bazel built the libraries and drivers and passed the prefix tests.
`JOBS=1 nice -n 19 bun "$D/generate.ts" --no-cache` accepted 4,764
declarations in 76 modules in 86.11 s. Both power variants reproduced the timed
programs. The list and map checks gave 8 and 33, then 11 and 44. All 23
numbers of `written_ty` agreed.

**Ran** [the batch commands](../own/images/README.md#run-a-batch).
The first 195 distinct [programs](PROGRAMS.tsv) reached 102 returns,
60 uncaught exceptions and 33 definition stops. 161 matched the visible
ending and both streams with an rc1 check. Those 195 took 13,751.24 s
for 524,807 moves, 26.2 ms per move including loading and recording views.
The measurements use the last compiled replay per ID.
`nice -n 19 bun "$D/image.ts" D0279 --quiet 100` confirmed the definition
raises MethodError at 94 where rc1 returns.

**Ran** `wc -l` on `$D` sources and `$P/src/*.antt`. Rattle has 342 lines
for evaluation, 114 for arithmetic and 171 for prefixes. AnTT has 4,323 lines
in tree including models, 111 in those three libraries' proof folders.
The staged project has 21,473 lines including copies. **Ran** `nice -n 19
bun "$D/terms/table.ts"`. One entry emits a separate checked `Ref` fold
in 201 lines. The move keeps its compact `Ref` layout.

**Ran** `nice -n 19 bash desk/own/profile.sh "$P" C171 47`. Successive visits
to list indexing 65 ticks apart accounted for 7,634,965 of 23,441,901 move
ticks. **Guess.** Repeated interpretation is the strongest case against
this road. It can take millions of ticks for a move. Fuel and the power
guard can refuse one, and memory can run out.
