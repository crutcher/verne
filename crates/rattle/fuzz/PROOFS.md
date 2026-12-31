# fuzz: proof ledger

What `fuzz` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `fuzz.budget` | `Budget::is_spent` is `specs.spent`: the cases are run or the seconds are used | proved: `is_spent` | |
| `fuzz.stops` | a session stops at its budget | checked: `stops_at_its_budget` | `fuzz.budget` |
| `fuzz.status` | a run's exit status is 0 if the property held, 1 if it failed, and 2 if a file couldn't be written, a stream file held no stream, the clock couldn't be read (with its own message), or no case ran (#1094) | checked: `says_when_the_clock_cannot_be_read`, and `says_when_nothing_ran_or_was_replayed` | |
| `fuzz.finds` | a session finds a false law, on the case that `check` finds it on | checked: `finds_what_check_finds` | `check.finds` |
| `fuzz.shrinks` | a find is saved as `check`'s shrinker leaves it, and `check_kept_pure` replays it | checked: `saves_the_least_case`; and in `nat_fuzz_tests`, whose copy of a law of `Nat` keeps a bug as a standing fixture, `finds_shrinks_saves_and_replays_a_planted_bug` and `check_kept_replays_the_find` | `check.shrinks`, `check.replays` |
| `fuzz.replays` | a failing stream is saved, and the next run replays it before any new case | checked: `keeps_a_find_and_replays_it_first`, and on disk `keeps_a_corpus_on_disk` | |
| `fuzz.corpus-others` | a host reads only the corpus files that the session uses (`find-*`, `new-*`, `running`), so another entry, a subdirectory or a file that can't be read, neither stops a run nor changes (#1095) | checked: `keeps_a_corpus_on_disk`, and `reads_only_the_files_it_uses` | |
| `fuzz.stopped` | the case that a run stopped in is kept by the next run, and a later one doesn't replace it | checked: `keeps_every_stopped_case`, and on disk `keeps_a_corpus_on_disk` | |
| `fuzz.guided` | features lead a run to a combination that the same number of cases without them misses | checked: `features_guide_it_where_chance_does_not_reach` | |
| `fuzz.stream-text` | `stream::read` gives back what `stream::write` wrote | checked: `stream_laws` | |
| `fuzz.command-line` | `parse` and `read` read the command line as the README says, `--replay`'s target and source and `--prune`'s rules included (#2009) | checked: `reads_the_command_line`, and `reads_the_replay_options` | |
| `fuzz.prune` | `--prune` removes exactly the `new-*` streams whose features the streams that stay all reach, the longest examined first; keeps finds and failing streams; reports a file that doesn't decode to a case, removing it only with `--delete`; and prunes the same corpus the same way (#2009) | checked: `prunes_what_others_reach`, `prune_reports_what_does_not_decode`, and on disk `keeps_a_corpus_on_disk` | `fuzz.replay` |
| `fuzz.replay` | `--replay` runs one stream through its target as the corpus replays it, reports it as a find is reported, and exits 0 if the property holds, 1 if it fails, 2 if there is no stream to read; it says when the stream isn't exactly a case (#2009) | checked: `replays_one_stream`, and on disk `keeps_a_corpus_on_disk` | `fuzz.replays` |
| `fuzz.marks` | every function ends and never panics, but those that state an exemption with its reason (`#[partial]` for the host's files and clock, in `host.rt`, and for `memory::run`, which goes on until its budget is spent); a caller's proof uses both | proved: `marks` | |
