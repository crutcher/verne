# Porting the source theorem into lowering

Start at `efe436913`. Keep the original `Refine.lower-refines` checking
after each step. [tools/legacy.sh](tools/legacy.sh) stages that proof up to
`ended-runs`, replaces the replay argument with [OldRoot](control/OldRoot.antt)
and appends the original theorem. The overlap lemma alone requires both
trees to finish. [Boundary](examples/Boundary.antt) now checks both a dead
and a taken break.

The names in the middle column belong to `lower/specs/Reval.antt`,
`lower/proofs/Refine.antt` and `lower/proofs/RevalLen.antt` unless qualified.

| Follow these modules in order | Change on main | Check before moving on |
|---|---|---|
| 1. Replay a walk. Use `Segment`, `Replay`, `Bare` and `OldRoot`. | Generalize the walk in `walk-then` and replace `ended-runs` with replay using the fuel and binding laws in `walk/lemmas`. | A finished walk replays with extra fuel. Empty bodies and a refusing binding recover the old proof. |
| 2. Define exits once. Use `Transfer`, `Chain.abort`, `Rule.link` and `Jump`. | Thread binding state through `RStep` and `then_r`. Replace `Sim`, `VSim`, `LSim`, `PSim`, `OpSim` and `then-sim`. Give `Jumped` and `JumpedV` the loop targets and result slot. | Only a value enters the next computation. `jump-sim`, `break-val-sim` and `return-sim` skip the rest of the arm. A throw can reach a handler in the same frame. |
| 3. Dispatch once. Use `Dispatch`, `Arguments`, `Preparation`, `Keywords`, `Splats` and `ForeignCall`. | Change `invoke_r`, `value_call_r`, `read_call_r` and `call_r`. Replace `main-step`, `mcall-sim`, `index-end-run`, `ref-sim` and `links-sim`. | Save each operand once in lowering order. Both index endpoints, comparisons and both calls to `iterate` use the frame’s world. Exhaustion cannot enter a catch. |
| 4. Restore the caller. Use `Room`, `Locals`, `Handling`, `Token` and `Cleanup`. | Lift `RevalLen.invoke-len`, `value-call-len`, `call-len`, `node-len` and `reval-len` over the new state. | Preserve the caller’s slot count and world across a call. At a throw keep the new process and binding. On leaving catch restore the previous exception stack. |
| 5. Prove placement. Use `Syntax`, `Automatic`, `Jumps`, `TryPlaced` and `Rescue`. | Separate `Extends`, `Room` and `InRange` from the execution cases of `diamond-sim` and `while-sim`. Check label destinations before and after renumbering. | Both branches fit even if only one runs. A continued iteration resumes before the next test or iterator call. An else arm runs after leaving its handler. |
| 6. Rebuild the pass. Use `Induction.sound`, `Root`, `Scope` and `NoJump`. | Extend `Supp`, `main-node`, `pass-refines` and `lower-refines`. Reuse the originals behind `Context`, `Deliver`, `Extensions` and `Locals`. | K caller instructions plus F per direct call require at most K + F fuel. Check `Transfers`, `Early`, `CatchCases` and the old fragment. |
| 7. Enter source methods. Use `Source`, `Method`, `Programs`, `Transit` and `During`. | Induct on call depth in the new call case. Factor the call case of `EvalIr.run_from_with` out of `Bridge`. | A selected file method runs from its source, including callbacks during installation. Never repeat dispatch or a binding write. |
| 8. Sequence files. Use `Ledger`, `Expanded`, `ModuleOrdinary`, `Imports` and `Persistent`. | Add corollaries above `lower-refines` for `RunWith.steps_w` and `Run.run_program_from`. Keep `Script.execute` separate for fallible writes. | Extend the archive at each definition. Recover agreement at every finished budget. `Imports.chain` sums bounds. A maximum suffices since each statement gets fresh fuel. |

## Two obligations before widening the port

**Methods in a module.** `Ledger.Linked` currently equates explicit code
with the lowering of its definition. Store the defining module with the
definition. Relate the installed code to `Homes.home_ci` and use that same
module for source reads, writes and declarations even on callbacks from Main.
Start with `baremodule_undefined.jl`, then `module_method_assigns.jl`.

**Jumps through handlers.** Keep the destination’s handler depth and
exception mark with each loop target. A return leaves before popping.
A loop exit pops before leaving. [Unwind](placement/Unwind.antt) proves
both orders restore the outer stacks. `Chain.abort` requires the saved
prefix only on a catchable throw. A refusal can stop with handlers
still installed. Preserve this distinction when porting `raise`.

[Pending.enter](placement/Pending.antt) proves the transfer into the
normal copy of a `finally`. [SelectExit.select](placement/SelectExit.antt)
recovers the matching `fin_exit` after the cleanup, given the saved tag.
Each later exit adds two executed instructions. [TagBranch](placement/TagBranch.antt)
and [TagLayout](placement/TagLayout.antt) locate them in `fin_dispatch`.
On ordinary completion the tag is -1. `SelectExit.normal` proves that
the dispatcher skips every arm if the table is shorter than `top`.

[ResumeExit.through](placement/ResumeExit.antt) proves an outermost
return across a normally finishing cleanup that preserves the tag and
return slots. Cleanup can change the process, locals and binding.
To discharge the premise, extend `Tracks` to protect reserved slots.
Its length equalities alone cannot preserve their contents. Give
`ensure` a real layout for both copies in `finally_tail` and bound
the table length by the emitted code. Prove the exceptional copy with
rethrow, exits that cross more handlers, and loop destinations.
An ordinary cleanup resumes the pending exit with the new state. A new
exit replaces it. Only then relax `Scope.valid`. Keep `Protected.clean`
until the proof handles rebinding in a protected world. The seven
[individual certificates](examples/Checked.antt) generated by
[draw.ts](census/draw.ts) are regression tests for this step.
