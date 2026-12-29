# When a call survives a definition

See [Recording and checking a call](ROUND2.md) for the journal, retirement,
the sum loop and the runnable Julia experiment.

A method can be installed yet invisible to an active frame. To reuse a
call proof it suffices to preserve the answers to the questions the
call actually asks, and to carry its effects through the change. The
frame age may differ from the newest world of the process.

[Twice](src/Twice.antt) builds a function by evaluating a declaration
and a method definition. It calls the function through Main. The two
bodies return 1 and 2. For any encoded Int the stages are

| State | Frame age | Selection | Answer | Effect on the type store |
|---|---|---|---|---|
| Only the Any method | newest | row 0 | 1 | Intern the call tuple |
| Call again | newest | row 0 | 1 | None |
| Add the Int64 method | previous | row 0 | 1 | None |
| Same extended process | newest | row 1 | 2 | None |

[Example](src/Example.antt) checks the signature handle. Its `warmReplay`
and `oldReplay` transport the full caller including the SSA fetch.
Separately, `transfer` carries a direct Main invocation at the old age,
and `blocked` rules out the old selection at the new age. The
method addition itself reuses the tuple. [Visible](src/Visible.antt)
warms both Bool and Int, then defines a Bool method. At the new age
the lookup check keeps Int and drops Bool.

## Reproduce

Use the [base-methods](../base-methods/README.md) prerequisites. The
Verne Git object is `92cd401b1784fbfc40c6932d00aa5e62f86c83c1`.
It supplies the evaluator even on a branch with different crates.
Use Bun, Git, tar, Rattle `3237c1496bb7566637d2bacf51c67d8c984d4e56`
and its matching AnTT. Set `RATTLE_ROOT` to that checkout, `ANTT` to
the absolute executable path and `EVAL_WORK` to an existing scratch
directory. From the repository root run

```sh
study=docs/frontier/rfc02/world-reuse
nice -n 19 bun "$study/run.ts" --quick --cold
nice -n 19 bun "$study/run.ts" --cold
```

The first line of output gives the private project directory. The quick
check skips Base. The full check also imports Rows, generates Families,
and checks all three edit families and their counterexamples. To repeat
the full check with a previous project's printed image, use

```sh
nice -n 19 bun "$study/run.ts" --cold --image "$P/Bake.out"
```

Here `P` is the earlier full project directory. [Tie.loaded](../base-methods/Tie.antt)
checks the image against the actual load either way. The driver uses
one worker and a 9 GiB checker limit. With `--cold` the final verdict
is `antt check --no-cache` of `src/WorldStudy.antt` and its imports.
The optional printing step can use the cache. The AnTT project enables
native naturals, characters and strings. It uses the type translation,
prelude byte checks and the extra unfolding declaration for
`Unheld.head_at` in [project.ts](../base-methods/project.ts).
The scripts leave generated sources and logs in that directory.

## What is sufficient

[Replay](src/Replay.antt) handles arbitrary IR, including loops and
nested calls. Pick a process update `d.edit` and a map `d.age` on
frame versions. Apply the same pair at entry and exit. The exit result
is identical, including throws and exhaustion. All other frame data
and the environment binding's state are equal. The guarantee on the
final process is exactly the chosen update. For example, `Example.patch`
replaces definitions and version, leaving the heap, bindings and
events alone. An update that discards fields gives no guarantee about
their previous contents.

`recordRun` follows the old control flow. `Ticket.Needs` is a conjunction
of proof obligations. A leaf asks that one local transition, including
the binding's handling of events, commute with the chosen update. A
method entry exposes its address, frame and destination before any
callee runs. Check the body at that address, recurse on the body,
restore the caller and check delivery. Also check requests and catches
where reached. The recursion decreases fuel along a path and depth at
a call. No premise asks for equality of the two recursive results.
`replayIn` connects this to `eval_ir_in` when entry agrees and the
update respects removal and restoration of the program bodies.

This is a sufficient rule. Its leaves can cost as much as the original
run. A local step can include a builtin, a write, or an entire error
diagnostic. A miss in dispatch alone does not fix the displayed list of
closest methods. In particular, the general runner rule keeps the
observed step, without requiring a unique internal derivation of it.

For a successful selection there is a finer rule.

1. [Operands.transfer](src/Operands.antt) starts at `s_call_with` on a
   Main global, for the ordinary function path with bodies. It checks
   the callee, arguments and choice of path in each machine. Main uses
   the binding partition at the frame's age. Absence matters because
   used modules, imports and Base may resolve the name. `sameName`
   fixes all user modules and Base bindings as a sufficient shortcut.
2. [Selection.calls](src/Selection.antt) starts with resolved values.
   `Selected` checks the actual dispatch answer after tuple interning,
   size and validity guards, the missing-Base-method guard, winning
   index, code address and contents, varargs packing and static slots.
   The numeric tuple handles can differ. The machines after installing
   the static-parameter stores must correspond. The remaining obligations
   concern the entered body. Both call rules end before delivery.
   Builtin and special call paths still have the runner rule.
3. [Growth.extend](src/Growth.antt) derives a fresh selection from an
   old one. Keep the same tuple handle and store **after** interning.
   Apart from the input node store and an appended table suffix, keep
   the definitions fixed. Keep seals and the selected body. This
   suffices with unchanged old visibility and definite misses for
   the suffix. Closed values with identical starting stores give the
   same tuple even across different tables (`closed`). Open types can
   make tuple formation inspect the table before dispatch.
4. [Delta.advance](src/Delta.antt) preserves the full dispatch answer,
   including ambiguity or failure, under those lookup conditions.
   [Window.reuse](src/Window.antt) caches the age, first future
   visibility boundary, tuple handle and answer. `expires` finds the
   boundary in a separate old-table scan, using each birth and each
   inclusive last world plus one.
   Keep the table prefix, stores and query handle fixed. Require the
   new frame age to be at least the saved age and below the boundary
   if present. Then `validate` needs at most two age comparisons and
   one verdict per new row. Both a hit
   and an inconclusive verdict reject. Even a harmless broad hit may
   force a recheck. An applicable competitor the winner cannot beat
   makes the saved selection impossible by `Selection.necessary`.
   No transitivity of specificity is needed.

The prefix and store identities are premises. A writer could supply
them by retaining immutable roots and appending a journal. Comparing
entire lists to establish them may erase the saving. With genuinely
different post-intern stores, the first unavailable transport step for
an old live closed signature `ty_a h` is equality of
`is_sub st ds ct h` across the two stores, even for old handles.
`types/lemmas/Stable.antt:193–214` concerns membership of a **value**
at an old handle with fixed declarations and equality test. This
study stops at that distinction.

[Cells](src/Cells.antt) shows why a memoized result also needs the
contents read through references, including aliased writes. An existing
cell read survives append. Two allocations at different lengths return
different indices even for identical contents. There is no renaming of
references here. A longer heap is fine when the required steps still
commute, as in the following families.

## A two-bit check for the Base calls

This is a separate specialization by symbolic evaluation. Fix the
exact Base root, one of the 117 signatures and its input hypotheses.
[Extension](src/Extension.antt) appends any list of heap cells and one
code body with two parameters including the function and no varargs.
The evaluator declares a Main function, defines its Any method and
returns normally. The version advances twice and the table grows by
one. The edit can introduce a fresh name or shadow one seen from Main.

| Single edit from that root | Accepted signatures | Excluded | Witness in [Contrast](src/Contrast.antt) |
|---|---:|---|---|
| `Main.wr_trial(::Any)` | 117 | none | |
| `Main.abs(::Any)` | 116 | row09 | `abs(7)` goes from refusal 2500 to 42 |
| `Main.!(::Any)` | 114 | row30, extra61, extra62 | `!(false)` becomes false. On two false values, `findfirst` and `findlast` go from 1 and 2 to `nothing` |
| Unrecognized edit | 0 | all | no law supplied |

In the two searches the outer source route stays the same. Conversely,
both lower loops (extra63–64) still stop at `eachindex` and `reverse`
respectively. Their observations survive even though the argument
`Main.!` changed. The count includes successes, errors and limitations.
Of the original calls, 80 entered source and 14 took a direct route.
There were 20 failed fetches and 3 rejections.
A call can still fail inside a source body.

[Guard.save](src/Guard.antt) can record two bits at the call site.
Each says whether a particular shadowing edit is safe. For Main
the proposal comes from the names in the fetch and operands. Base
entries propose both bits. The proposal has no force on its own.
[rows.ts](rows.ts) takes the first public theorem for each distinct
call expression in [Rows](../base-methods/Rows.antt), retaining
117 of 120 requests. For each it emits three declarations into
`src/Families.antt` in the private project.

* `card…` checks the two bits by reduction.
* `fit…` establishes the law for every permitted edit, including
  arbitrary code contents and heap suffix. It reduces both runs.
  Four rows split the four possible Boolean pairs.
* `keep…` applies `Guard.reuse` to the original theorem. All its
  bounds remain. The route, innermost failure location and result in
  [Call.observe](../base-methods/Call.antt) agree. Each residual
  process equals its own input except for a possible suffix of type
  nodes (`OnlyIntern`). The suffixes need not be equal. This constrains
  final state only.

A run may now retain the row, inputs and card. Given the writer's
edit tag, `check` distinguishes four cases and inspects at most one
bit. It performs no fetch, dispatch, recursive execution or heap
comparison. Even an unbound row would otherwise require a fetch.
This counts operations in the definition. It excludes identification
of the root, row and inputs, and proof generation. No time bound on
the implementation follows. A version number or an unauthenticated
tag cannot establish the edit. A second edit, an arbitrary overload
of a Base method and a session resumed from a previous residual are
outside this family. Reusing a theorem about an observation does not
itself materialize the residual store for the next call.

## Which definitions each proof uses

Line numbers refer to the pinned `crates/verne`, before the file move.
`E` means `eval/specs/EvalIr.antt`. Other evaluator files are beside it.
These are the places to check when porting the lemmas.

| Here | Definition used |
|---|---|
| Replay.move, replayIn | E:89–121 frame and entry, 2048–51 eval_ir_in. Store:100–107 definition and body updates |
| Replay.single, child, continuation | E:1314–21 told_m, 1930–66 s_step and run_control, 396–401 returned_from, 546–58 body_at and run_called |
| Replay.walk, nested | E:1971–2016 caught, run_from_with, runner and run_alone |
| Operands.sameName, resolve | Process:149,525 kind_at and find_at. Modules:291–304 used_read and seen_found. E:231–272 read, 983–85 s_fn, 1868–73 s_user_call, 1915–20 s_call_with |
| Selection.openEdge, Growth.extend | Construct:136–161 dispatch_type. E:429–457 entry_frame and statics_at, 496–536 s_apply. Unheld:212–224,249–270 win_ids, win_own and unheld |
| Selection.necessary | dispatch/lemmas/Dispatch.antt:216–230 dispatch-runs |
| Delta.advance, Window.reuse | dispatch/specs/Lib.antt:40–70 covers and verdict, 158–219 applicable entries, give-up and dispatch. dispatch/lemmas/Frame.antt:30–181 append lemmas |
| Twice, Example, Visible, Extension | E:715–724 probe, 1371–1380 declare_m, 1428–35 define_vals, 1510 define_m. Define:85–107 declare_defs and define_defs |
| Cells.appended, different | Reflect:684–688 cell_field. E:1723–29 new_cell, 1742–52 new_m |
| Guard.reuse, Contrast, Families | Adjacent base-methods project, especially Tie.loaded, Call.caller, Call.observe and Rows. The entry route uses E:1066–70 s_builtin for builtins and the ordinary path for other values |

## Julia's compiler

Julia 1.14.0-rc2 at `ca0c5c992f` has a related but distinct contract.
In `Compiler/src/stmtinfo.jl:309–359,557–564`, inference records full
and partial answers, missing lookups and explicit invoke signatures.
`Compiler/src/typeinfer.jl:943–977,1018–1026` turns forward edges into
backedges to callers from bindings, method tables and method instances.

In `src/gf.c:3771–3795`, method activation examines intersections
with specializations. The path runs through `invalidate_specialization`
(line 3746) and `invalidate_code_instance` (line 2465). The similarly
named `invalidate_method_instance_caches` at line 6531 belongs to the
whole-cache reset. Lines 2617–2693 distinguish explicit invoke
signatures and ordinary dispatch, including possibly ambiguous edges.
Lines 2986–3019 handle missing lookups. Lines 2481–2486 and 2513–2552
cap affected code's last valid world and propagate to callers.
For bindings, `Compiler/src/abstractinterpretation.jl:4271–4295` and
`Compiler/src/bindinginvalidations.jl:113–145,168–173` compare abstract
loads and effects and, for globals, the binding used for writes.

A surviving caller may still dispatch dynamically or load a mutable
field each time. Its answers may differ. A cache of answers would have
to cover those reads too. The theorems here concern the Verne evaluator.
They establish no correctness claim about Julia's compiler.
