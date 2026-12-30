# passes: proof ledger

What `passes` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `passes.tail_at` | `tail_at` is `specs.tail_at`: RFC 13's walk from the call, bounded by the body's length | proved: `tail_at` | |
| `passes.tail_sites` | `tail_sites` is `specs.tail_sites`: the statements where `tail_at` holds, in order | proved: `tail_sites` | `passes.tail_at` |
| `passes.tail_at-shapes` | on RFC 13's `lowered.out` shapes, `tail_at` finds the adjacent pair, a slot then a read, and a join (tail), and refuses a call's value used by a call, a `leave`, a `GotoIfNot`, a global store and a cycle of `goto`s | checked: `shapes_of_lowered_out` | `passes.tail_at` |
| `passes.tail_at-sound` | RFC 13's `trivial-suffix`: if `tail_at x p`, the caller resumed at `p + 1` with a carrier holding `v` reaches `returned v` within `length x` moves, each going on with no throw, changing only its own frame, with no process change and no event | open: #1695 | `passes.tail_at` |
| `passes.mark_tails` | `mark_tails` is `specs.mark_tails`: each call where `tail_at` holds becomes a `tail_call`, the rest as it is | proved: `mark_tails` | `passes.tail_at` |
| `passes.erase-mark_tails` | `erase (mark_tails x) ≡ erase x`: the pass keeps the code's Julia meaning | proved: `erase-mark_tails` | `passes.mark_tails` |
| `passes.mark_tails-sound` | RFC 13's `SoundTails`: on Julia code, every `tail_call` of `mark_tails x` sits where `tail_at` holds on its Julia meaning | proved: `mark_tails-sound` | `passes.mark_tails` |
| `passes.compile` | `compile` is `specs.compile`: each pass of the pipeline that is on, in order | proved: `compile` | `passes.mark_tails` |
| `passes.none_enabled` | `none_enabled` is `specs.none_enabled`: every pass's switch off | proved: `none_enabled` | `passes.compile` |
| `passes.compile-none` | with no pass on, the stage is the identity | proved: `compile-none` | `passes.compile` |
| `passes.erase-compile` | whichever passes are on, the stage keeps the code's Julia meaning | proved: `erase-compile` | `passes.erase-mark_tails` |
| `passes.mark_tails-passes` | `Passes` (#3908, eval's pass relation) from a run of `x` to a run of `mark_tails x`: while `tail_call` runs as `call` the runs are equal (`equivalent-passes`); with tail moves on, it is RFC 13's `tail-sim` (#1697) | open: #3908 | `passes.erase-mark_tails`, `passes.mark_tails-sound` |
| `passes.marked-runs-alike` | on the run corpus and 500 generated programs, marked code keeps its meaning and runs alike on both evaluators | checked: `the_run_corpus_runs_alike_marked`, `generated_programs_run_alike_marked` | `passes.mark_tails` |
| `passes.marks` | every function ends and never panics, but those that state an exemption with its reason (`#[partial]` for a test); a caller's proof uses both | proved: `marks` | |
