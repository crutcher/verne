# Seven tests of a running Julia program

This folder tries seven things that RFC 02 asks of a running program whose call frames are data: depth, a step budget, traces, waiting for input, tasks, roots and moving a saved state. Each has a Julia program in [programs](programs). Much of what they ask works in the definition, often with an AnTT proof, but `readline` stops after its prompt and a Julia program still cannot start a second thread.

From the repository root, on a Linux checkout set up as in [the evaluator guide](../evaluator/README.md#what-it-needs), run

```sh
nice -n 19 bun docs/frontier/rfc02/needs/run.ts
```

This checks the seven cases, a `readline` control and five small uses. It prints its work folder first. Call that folder `W`. Keep it to reopen the failure. Generated images, text states, binaries and logs stay there. No generated image belongs in the checkout.

* The driver uses `JULIA` (1.14.0-rc1), `ANTT` and `RATTLE` as [find.ts](../evaluator/find.ts) does. Files go to `EVAL_WORK`, or else to the temporary directory. The CLI is built with Bazel, or without its proofs by a kit that `RATTLE_KIT` names. Set `VERNE` or `EVAL_BIN` to use existing executables.
* The host controls use `julia -O1 --startup-file=no --threads=1` and `verne FILE` with and without `--machine`. Each file is the source in [programs](programs) plus a call inside `println`. The driver supplies `abc` and LF on stdin. It checks the output, status and diagnostic class. Timing and internal states are outside this host comparison. See `hosts.tsv` and each `.out` and `.err` in `W`. `ready>unsupported` means stdout was `ready>` and stderr reported an unsupported feature.
* [run.ts](run.ts) uses [export.jl](../definition/tools/export.jl) directly. `seven.jl` joins deep, budget, trace, tasks, garbage and file in that order. `listen.jl` joins line and readline. The exporter runs cases more than once, so it gets repeated equal lines. Source line numbers below are in these files. The definition runs the exported calls. The final display of their return values is a convenience of the host comparisons.
* "Proved" below means `antt check` accepted the cited files without holes. The runner checks `W/needs/src`, `W/archive/src` and `W/comparison/src` separately with `--no-cache`. Each project has a `check.log`. Theorems are in [proofs](proofs) and [reader](reader). The images, the exporter, the research evaluator, host compilation and profile agreement are outside these proofs. [Sample.antt](proofs/Sample.antt) is also printed and run through the evaluator. Its seven numbers are `1001 20 18 3 40 2 42`. The first is a frame count and the sixth an object count. The others are return values.

## What to look for

Each proof below is about a specific image. References under `src` in this section are to the source of [the definition](../definition/src).

1. **Depth.** [deep.jl](programs/deep.jl) exports the recursive method via `descend(3)`. The hosts call `descend(1000000)`. [Depth.antt](proofs/Depth.antt) starts that same method directly, without its wrapper. `push` and `pop` run actual statements on arbitrary callers. It is proved that each positive level takes 17 moves down and 5 back up. Entry and the base case take 11 more in total. `peak` measures at entry to the base case. Arithmetic calls may temporarily add more frames. `returns` covers every nonnegative Int64. The ids in the proof come from `SevenImage.antt`, including `typeof(descend)` at 113. The proof checks the ordinals by computation. A new exporter can require renumbering.

   The research evaluator counted 1,001 frames at move 17,001. Asking for the count at move 17,000,001 aborted the evaluator with `live graph exceeds configured space`. It produced no Julia result. To reproduce that resource probe separately, append `--deep-probe` to the command above. The driver recognizes that diagnostic. The default checks the million by induction and avoids repeating the abort. The source shows that the evaluator tries to double its space once the live words exceed one third of its limit, and asserts at most 67,108,864 words per space ([heap.rt:146–153](../evaluator/src/heap.rt#L146)). We have not measured the depth of failure. The limit concerns the evaluator's graph of terms.

2. **One budget.** [budget.jl](programs/budget.jl) calls a second loop four times. [Runs.antt](proofs/Runs.antt) proves that three frames are pending at the 100th move, that the run is still unfinished at 414, and that splitting 415 moves gives the same state. There is no budget exception. A driver counts moves. An engine tick can contain several, and a single statement can do substantial work (`Run:36–43`, `Meaning:25–31,123–143` and `Driven:267–271`). See [questions Q4](../register/questions.md#L20) for the finer limit.

3. **Trace.** [trace.jl](programs/trace.jl) throws 17 in `leaf`. `Runs.before`, `unwound`, `lines` and `caught` prove the change at move 14, the saved source locations and the return of 18. A handler saves `Caught.trace` (`Step:280–294,313–316`), but `Ending.uncaught` carries only the value (`State:270–274`). The array is rejected (`Tasks:165–174`), and [table.tsv:398](../definition/table.tsv#L398) has no row implementation for `jl_get_backtrace`. The extra [rc1 control](controls.jl) catches a call of `one()` and prints the top five names. Its catcher differs from `t003`.

4. **Wait.** [line.jl](programs/line.jl) counts bytes up to an LF. [Line.antt](proofs/Line.antt) proves the write request at move 208. After six bytes are acknowledged, move 535 waits for one byte. A quiet move leaves the whole state unchanged. From there one log gives `a b c LF` in four separate replies, another gives only LF. This is scripted host input. It tests neither terminal buffering nor EOF. [readline.jl](programs/readline.jl) stops **after the prompt** on the exported file stream (`Outside:48–52,127–136`, `Step:207–213`, [export.jl:824](../definition/tools/export.jl#L824) and [table.tsv:250](../definition/table.tsv#L250)). rc1 reads a byte through `jl_fs_read` (`base/filesystem.jl:356–365`).

5. **Tasks.** In [tasks.jl](programs/tasks.jl) the parent starts the child, receives 19, sends 38 and gets 40. The child remains suspended. `Runs.handoffs` proves which task is running on both sides of moves 246, 436, 633 and 830. `exchanged` proves 40 at 905. Switching tasks is possible. Starting a second thread from a Julia program is still missing (`Tasks:81–98`, `Step:309–310,333–340` and [questions B3](../register/questions.md#L9)).

6. **Roots.** [garbage.jl](programs/garbage.jl) leaves the original parcel with 41 in a caller. [Roots.antt](proofs/Roots.antt) counts only new objects. At move 200, direct references in slots and statement values select ids 0 and 9. It is proved that with only these and the starting objects, the last 16 moves succeed and agree on every surviving field. Keeping either one alone leads to refusal. These parcels only hold integers. The definition allows refusal even on an address search (`Collect:16–40` and `Moves:286–299,335–353`), and its runtime does no collection (`Runtime:309`). A general collector would need transitive reachability, other tasks, handlers, captured exceptions, definitions and a policy for raw pointers. `controls.jl` repeats the shape in rc1 with weak references and two preserved objects. It counted 2 of 10 after a full collection. This observation is separate from the uninstrumented run.

7. **Transfer.** [file.jl](programs/file.jl) stops in the second `inc`. [archive.ts](archive.ts) takes `antt nf --whole` of the state. It changes printed name qualifiers and adds imports, with no replay of the prefix in the reader. `archive/src/Frozen.antt` was 346,654 bytes including definitions and heap. [Receipt.antt](reader/Receipt.antt) proves, in a fresh process with access only to the definition and the two saved modules, that nine more moves are short and ten give 42. Only then does [Equal.antt](reader/Equal.antt) import both projects to compare the entire state at the cut and at the end. This is a trusted local text format. No cross-version reader, live OS handle or different engine was tested. The definition specifies the cut and what an engine must decode (`Meaning:25–31` and `Driven:67–70`). The evaluator's own [parts.rt:1–5](../evaluator/src/parts.rt#L1) saves the evaluator, a different object.

## Open a crash and try another history

Pass the printed archive directory and any moves from 0 to 11. Use only trusted local projects. The reader checks and evaluates AnTT code.

```sh
nice -n 19 bun docs/frontier/rfc02/needs/rewind.ts "$W/archive" 11 10 6 1 0
```

```text
Move 11  leaf:26  ←  four:27  ←  three:28  ←  two:29  ←  one:30  uncaught 17
Move 10  leaf:26  ←  four:27  ←  three:28  ←  two:29  ←  one:30
Move 6  three:28  ←  two:29  ←  one:30
Move 1  one:30
Move 0  (no frames)
```

`Failure.antt` holds the start of `one()` without its handler and the length of its quiet log. `Receipt` proves the 11 moves. Replaying prefixes recovers earlier locations. [Replay.antt](proofs/Replay.antt) also proves that a different exception, injected at the caught run's throw site, gives 41. In the parcel case it checks the old and new heap and next name at the edges of an allocating line. Going back selects the old state. Four moves redo it exactly. There is no prompt editor or inversion of arbitrary effects.

[Orders.antt](proofs/Orders.antt) builds a two-thread state by hand using `with_new` and `with_task`. Each writer requests a one-byte write. The scripted host answers 1 each time. `weave` takes the next event of either remaining list at each of four positions. It is proved that all six schedules preserve each writer's local order and reach one unfinished state. Three histories record writes in order `AB` and three in order `BA` (`observable`, `identical`). Both writers stand at return with 1, the number of bytes written, in their first statement slots (`putc_results`). This covers scripted histories only.

The original scripts used the character codes 65 and 66 as replies. The corrected replies count bytes, as in [Claim.antt:60](../evaluator/theorem/Claim.antt#L60). The definition's [`ios_putc`](../definition/src/Outside.antt#L152) returns the count that the host gives. Until 2026-12-27 it returned the character code. The rc1 control in [controls.jl](controls.jl) wrote `AB` to an `IOStream` and got 1 for each write (see rc1's `base/iostream.jl:406–409` and `src/support/ios.c:1105–1117`). So the return values agree. The order test makes no claim of rc1 equivalence or live scheduling.

`Moves:99–111` equates states under conditions, and `Meaning:153–172` separately defines the ordered conversation. Reducing a schedule search needs a proof for the observations too.

In `W/julia` the command below prints the original two-thread example. Its second thread uses `made (start 0) 0`, the corresponding task object is in the heap and the parent still has `made = 0`. Set `ANTT` to the checker executable for this separate inspection.

```sh
nice -n 19 "$ANTT" nf --whole --process-memory 2GiB -j 1 src/TwoThreads.antt both >both.nf
```

The example adds that object directly (`TwoThreads:20–26,39–51`), while the counter starts at zero (`Run:23–27`). The first parent allocation would replace the object (`Verbs:179–186` and `Maps:30–32`). The equality of schedules can hold anyway. This is a defect in the hand-built example. No such conflict was shown from an ordinary boot. `Orders.reserved` checks that the parent will use id 1 in the new example.

[Keys.antt](reader/Keys.antt) tests the keys in `heap`, `tasks`, `makers` and `numbers`. Every `made r k` requires a maker for `r` with a counter greater than `k`. A missing maker reads as zero (`Verbs:106–107,173–174`). For **any** state passing this test, `free` proves that the next name of **any** maker is absent from all four maps. `Receipt` checks both files and `Equal` checks the swept heap and writer pair. This is one condition on a restore. It says nothing about references embedded in values, about whether that state was reached or about preservation by all moves. In particular the host can inject a value (`State:232–236`). A full invariant needs a rule for those inputs.

## What ships

The seven rows of `origin/rfc/02:docs/frontier/rfcs/02-the-machine.md` are at lines 85–97. Its opening verdict concerns another branch. [Machine design](../../../design/machine.md#L89) lines 89–98 and 117–148 describe the two roots, equivalence and live effects. In `crates/verne` see

* `cli/src/session.rt:1–9,231–274` for the actual choices. `cli/verne/src/main.rt:61–85,100–121` writes during a run. `eval/lemmas/Machine.antt:515–541` covers an in-process pause.
* `semantics/src/lib.rt:50–60` sets the depth and fuel. `eval/src/eval_ir.rt:1660–1670,1691–1706` saves and restores fuel. `eval/src/eval_ir.rt:1084–1097` appends a mutable instance. `eval/src/process.rt:156–167` holds the vector of cells.
* The rc1 serialization control yielded before calling `serialize`. rc1 rejects started tasks that have yet to finish (`stdlib/Serialization/src/Serialization.jl:595–599`).

As a design, not yet built or tested, we suggest counting moves at the host boundary. Keep a checkpoint's history outside the state, anchored to an image and profile. Include the thread, input and position of every delivered effect. An unanswered prompt is different from one already delivered outside but still awaiting an answer. Keep `Frame.world`, `Handler.world` and `State.defs.events` together (`State:173–177,209–225`). Dropping those versions risks changing dispatch on undo. A suspended foreign callback would need an explicit continuation and a shared budget. See `Step:120–125` and [the register](../register/ideas.md#L23).
