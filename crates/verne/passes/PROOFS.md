# passes: proof ledger

What `passes` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `passes.tail_at` | `tail_at` is `specs.tail_at`: RFC 13's walk from the call, bounded by the body's length | proved: `tail_at` | |
| `passes.tail_sites` | `tail_sites` is `specs.tail_sites`: the statements where `tail_at` holds, in order | proved: `tail_sites` | `passes.tail_at` |
| `passes.tail_at-shapes` | on RFC 13's `lowered.out` shapes, `tail_at` finds the adjacent pair and a join (tail), and refuses a value through a slot, a call's value used by a call, a `leave`, a `GotoIfNot`, a global store and a cycle of `goto`s | checked: `shapes_of_lowered_out` | `passes.tail_at` |
| `passes.tail_at-sound` | RFC 13's `trivial-suffix`: at a call where `tail_at x p` holds, its value `val` at `%p`, the recursion's run of the caller from `p + 1` returns `val` with the process and the binding's state as they were, or ends at a limit (out of fuel, or an exception no program may catch); any binding, any runner | proved: `tail_at-sound` | `passes.tail_at` |
| `passes.tail-fact` | a place a sound code's `TailPosition` fact lists is one where `tail_at` holds, so `tail_at-sound` applies at every place `prepare` records (`prepare-sound`) | proved: `tail-fact` | `passes.tail_at-sound`, `passes.prepare-sound` |
| `passes.defined_slots` | `defined_slots` is `df.defined_slots` and every function of `defined.rt` its spec: the search, then the check | proved: `defined_slots` | |
| `passes.check` | `check` is `df.check`: the entry's set within the arguments' slots, and every edge kept | proved: `check` | |
| `passes.defined-check` | the defined slots' result is always a certificate (`df.check`): the search's when it passes, else the empty one | proved: `defined-check` | `passes.defined_slots` |
| `passes.defined-shapes` | on a store, a join, a `newvar`, a `try` and a loop, `defined_slots` finds the sets Julia's definite assignment does; a set claiming more than the arguments at entry fails the check | checked: `defined_slots_must_analysis` | `passes.defined_slots` |
| `passes.kept-needs` | a fact a transform keeps rests only on facts it preserves | proved: `kept-needs` | |
| `passes.require` | `require` is `mg.require`: the cached result, a run cached in the facts, or refused when not planned | proved: `require` | `passes.tail_sites`, `passes.infer` |
| `passes.manager` | `apply`, `AnalyzerPhase::run`, `OptimizerPhase::run` and `prepare` are their specs (`mg.apply`, `mg.analyze`, `mg.optimize`, `mg.prepare`) | proved: `prepare` | `passes.require` |
| `passes.infer` | `infer` is `fx.infer`: a `world_stable` mark when every statement keeps to its frame, then a `quiet` and `effect_free` one when every statement acts on its frame alone, each at the world given, reading nothing | proved: `infer` | |
| `passes.pure-s_step` | the step of a statement that acts on its frame alone (`pure_frame`) gives a plain control and keeps the process | proved: `pure-s_step` | |
| `passes.infer-sound` | every mark `infer` gives is `MarkSound`: each effect it names holds of every run of the body from where the mark holds, through every binding in its regime, at every depth and fuel | proved: `infer-sound` | `passes.infer`, `passes.pure-s_step` |
| `passes.infer-frame_only` | `infer` marks a body that keeps to its frame, adds `quiet` and `effect_free` for one with no call, and leaves one with a `latestworld` or a global's store unmarked | checked: `infer_marks_frame_only_bodies` | `passes.infer` |
| `passes.run-sound` | each analysis's run is sound | proved: `run-sound` | `passes.tail_sites`, `passes.infer-sound` |
| `passes.sound-weaken` | a result that claims less than a sound one is sound | proved: `Sound-weaken` | |
| `passes.prepare-sound` | every fact of `prepare s cx c` is sound, for every `s`, `cx` and `c` | proved: `prepare-sound` | `passes.run-sound` |
| `passes.optimize-exit` | every analysis the evaluator must find (`at_exit`) has its result after the optimizer | proved: `optimize-exit` | `passes.manager` |
| `passes.optimize-none` | with no transform on, the optimizer and `prepare` change no statement (`optimize-none`, then `prepare-code`) | proved: `prepare-code` | `passes.manager` |
| `passes.apply-drops` | a fact a transform doesn't preserve is gone after its step | proved: `apply-drops` | `passes.manager` |
| `passes.free-check` | `calls::free_check` is `specs/Effects.antt`'s `free_check` (#3914): the table check | proved: `free_check` | |
| `passes.free-reads` | `calls::free_reads` is `specs/Effects.antt`'s `free_reads` (#3914): the search for the check's readings | proved: `free_reads` | |
| `passes.free-mark` | `calls::free_mark` is `specs/Summary.antt`'s `free_mark` (#3914): the mark a checked table gives its bodies | proved: `free_mark` | |
| `passes.free-sound` | each body of a table `free_check` accepts has `free_mark`'s `effect_free` and `quiet` with that table (`MarkSoundIn`) | proved: `free-sound` | `passes.free-check` |
| `passes.free-check-cases` | `free_check` takes calls of Main's global that a `read_function` reading names, and refuses a missing reading, one of another module, a method lookup among the readings, and a global assigned | checked: `free_check_takes_calls_its_readings_name` | `passes.free-check` |
| `passes.nothrow-check` | `pinned::nothrow_check` is `specs/Effects.antt`'s `nothrow_check` (#3914, E4 layer 4c): the table check for `nothrow` through pinned calls | proved: `nothrow_check` | |
| `passes.pinned-mark` | `pinned::pinned_mark` is `specs/Summary.antt`'s `pinned_mark` (#3914): the mark a table `nothrow_check` accepts gives its bodies | proved: `pinned_mark` | |
| `passes.pinned-sound` | each body of a table `nothrow_check` accepts has `pinned_mark`'s `nothrow` with that table (`MarkSoundIn`): a calm statement throws nothing catchable, and a pinned call enters one method, whose row keeps the process (#3914, E4 layer 4b) | proved: `pinned-sound` | `passes.nothrow-check` |
| `passes.nothrow-check-cases` | `nothrow_check` takes a call of Main's global on literal arguments that a `calls_entry` reading names with the same literals, its value to the statement or to a slot, and refuses other values, another callee, a non-literal argument, a `read_function` reading alone and no reading | checked: `nothrow_check_takes_pinned_calls` | `passes.nothrow-check` |
| `passes.pinned-reads` | `pinned::pinned_reads`, the search for the check's readings, is unproved: what it finds, `nothrow_check` decides | checked: `nothrow_check_takes_pinned_calls` | |
| `passes.linked-sound` | a linked mark (basis `linked`, the table checks' marks) holds with every table that accepts it (`accepts`: lawful, and each effect proved by `free_check` or `nothrow_check` over the body and the table), from `free-sound-over` and `pinned-sound-over` (#3914, E4 layer 5) | proved: `linked-sound` | `passes.free-sound`, `passes.pinned-sound` |
| `passes.link-accepted` | every linked mark of a table `link_with` gives is accepted by that table, with any readings; the checks read statements and defined slots, never marks (`accepts-map`) | proved: `link-accepted` | `passes.link` |
| `passes.link` | `link::link` runs the unproved searches, then `link_with` (which is `specs/Link.antt`'s); its result's linked marks are all accepted | proved: `link` | |
| `passes.link-sound` | linking keeps every fact sound (`SoundFacts Sound`, with `Sound Effects` by each mark's basis, `MarkSoundBy`) | proved: `link-sound` | `passes.linked-sound` |
| `passes.valid-sound` | a mark whose check at use passes (`valid_at`: readings hold at the world, and a linked mark accepted by the run's table) holds with that table: the one check after a method is added (#4418's entry check) | proved: `valid-sound` | `passes.linked-sound` |
| `passes.link-cases` | in a process that defines `f(x::Int)`, `pinned_reads` finds the reading that pins `f(1)`; `link` marks the table, its marks are accepted and usable; a table grown by a body that prints, or no table, refuses them | checked: `link_marks_a_table_its_check_accepts` | `passes.link` |
| `passes.prepare-planned` | `prepare` computes nothing under the reference profile and only the tail positions with tail calls on | checked: `prepare_runs_only_what_is_planned` | `passes.manager` |
| `passes.drop-ints` | `ints::drop_unused_ints` is `specs/Ints.antt`'s `drop_unused_ints`: the body with `nothing` for each unused statement that is silent where its places are known | proved: `drop_unused_ints` | |
| `passes.version-table` | `versions::IntVersions` holds, for each body looked at so far, whether it has a version and the version's code, as `specs/Versions.antt` says (`Fit`): from the empty table on, for any program, also when the program gets more bodies. `enter`, `make` and `code` have the contracts of eval's trait `Versions` | proved: `look` | `passes.drop-ints` |
| `passes.versions` | the machine's run that may enter these versions where the check says yes ends as the run without them: the same result, process and binding state, for every program, binding and limit (#4418) | proved: `versions-kept` | `eval.versions`, `passes.unused-ints` |
| `passes.version-example` | a call of `f(a, b) = (a + b; a)` with two `Int64` enters its version, and with another value it doesn't (also in the kernel, `example-enters` and `example-stays`) | checked: `versions_of_unused_sums_are_entered_with_ints` | `passes.version-table` |
| `passes.version-run` | a whole run of such a call enters the version once with two `Int64`, never with a `Bool`, and gives the same answer | checked: `a_run_enters_a_version_where_the_check_says_yes` | `passes.version-table` |
| `passes.call-run` | a whole run of any program with the versions that have a call written out ends as the run without them, or that one is out of fuel | proved: `call-run` | |
| `passes.call-run-enough` | where the run without them isn't out of fuel, result, process and binding state are the same | proved: `enough` | `passes.call-run` |
| `passes.unused` | `drop_unused`, on the main code and every method body, and then any facts kept, keeps what a program does: eval's `Passes`, for every process, host, depth and fuel | proved: `unused-passes` | `passes.in-place` |
| `passes.in-place` | any edit that keeps the number of statements, and at each place leaves a statement that reads no blanked place or puts one silent statement for another whose value nobody reads, keeps what a program does | proved: `in-place-passes` | `passes.in-place-along` |
| `passes.in-place-along` | the same where what goes is silent only in the states that a property holds of, if the start has it and every step keeps it | proved: `in-place-passes-along` | `passes.wiped` |
| `passes.ints-kept` | the slots and values that a checked table names hold an `Int64`, or Base's `+`, before each statement, along every run and whatever it calls | proved: `ints-kept` | |
| `passes.unused-ints` | `drop_unused_ints` keeps what a program does, where a property that every step keeps makes true what each body takes for granted | proved: `unused-ints-passes` | `passes.in-place-along`, `passes.ints-kept` |
| `passes.unused-local-ints` | with nothing taken for granted it does so for every program | proved: `unused-local-ints-passes` | `passes.unused-ints` |
| `passes.calm` | with Main's `+` it does so for a main code that only acts on its frame, but for `+` of known `Int64`s, if nothing binds Main's `+` at the start | proved: `calm-passes` | `passes.unused-ints` |
| `passes.int-args` | with `Int64` parameters it does so for a program of such statements that calls its own functions, where every method of a body declares `Int64` at the places that the body takes for granted, and no call enters another kind of body | proved: `int-args-passes` | `passes.unused-ints` |
| `passes.wiped` | a statement that reads none of the frame's places `d` does the same whatever they hold | proved: `blind-step_with` | |
| `passes.marks` | every function ends and never panics, but those that state an exemption with its reason (`#[partial]` for a test); a caller's proof uses both | proved: `marks` | |
