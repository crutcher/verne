# Porting the source theorem into lowering

Work against `efe436913`. Keep the original `lower-refines` checking
throughout. Its pass induction covers exits missing from the new tree.
For example, [Boundary](examples/Boundary.antt) proves that the old
fragment accepts `while true; break; end`. The new tree runs out at
every budget, while the lowered code returns `nothing` at fuel 16.

Names below refer to `lower/specs/Reval.antt`, `lower/proofs/Refine.antt`
and `lower/proofs/RevalLen.antt`. Each row gives a check to keep before
starting the next one.

| Step and model here | Change on main | What must still hold |
|---|---|---|
| 1. Replay a walk. Follow `Segment`, `Replay`, `Bare` and `OldRoot`. | Generalize the walk used by `Refine.walk-then` and replace `ended-runs`. Use the evaluator’s fuel and binding laws in `walk/lemmas`. | A finished walk replays with extra fuel. With no bodies and a refusing binding, the original theorem still checks verbatim. |
| 2. Join computations. Follow `Chain.chain` and `Rule.link`. | Thread binding state through `Reval.RStep` and `then_r`. Generalize `Refine.Sim`, `VSim`, `LSim`, `PSim`, `OpSim` and `then-sim`. | Only success enters the continuation. Preserve both states on a throw. Carry `Jumped` and `JumpedV` through the join so `jump-sim`, `break-val-sim` and `return-sim` survive. |
| 3. Dispatch once. Follow `Dispatch`, `Arguments`, `Apply` and `Named`. | Route `Reval.invoke_r`, `value_call_r`, `read_call_r` and `call_r` through the frame’s runner. Replace `Refine.main-step` and `mcall-sim`. Include `index-end-run`, `ref-sim` and `links-sim`. | Evaluate each operand once. Endpoint lookups and comparisons see user methods. Exhaustion stays uncatchable. |
| 4. Close the local invariant. Follow `Chain.Tracks`, `Locals` and `Room`. | Lift `RevalLen.invoke-len`, `value-call-len`, `call-len`, `node-len` and `reval-len` over the extra state. | A callee may change the process and binding. The caller recovers its slot count and frame version on success and failure. |
| 5. Separate placement from execution. Follow `Placement`, `Syntax`, `Automatic` and `Join`. | Factor `Extends`, `Room` and `InRange` out of the execution cases of `Refine.diamond-sim` and `while-sim`. | Both arms have valid slots, labels and instruction offsets even when only one runs. Derive placement from syntax and size bounds. |
| 6. Rebuild the pass. Follow `Induction.sound`, `Root` and `Overlap`. | Extend `Refine.Supp`, `main-node`, `pass-refines` and `lower-refines`. Keep the old exit cases. | K caller instructions plus F per direct call require at most K + F fuel. Check agreement on common finished inputs with no bodies. |
| 7. Enter source methods. Follow `Source`, `Method`, `Programs` and `Transit`. | Extend the new call case of `Reval` and its `Refine` proof by induction on call depth. | Match the chosen body number to its source. External calls can call back without repeating dispatch or writes. |
| 8. Install and sequence. Follow `Install`, `Ledger`, `WholeLine`, `Wide` and `Whole`. | Add file corollaries above `lower-refines` for `Run.run_program_from` and `RunWith.steps_w`. | Each definition extends the source table. Take the maximum bound over reached statements. Check agreement at every finished budget and the exact loop threshold. |

## What to reuse

[tools/legacy.sh](tools/legacy.sh) adapts imports for the standalone
checker and stages the original pass through the start of `ended-runs`.
It appends the original `lower-refines` to `OldRoot`. This preserves the
wider theorem via shared replay. `Overlap.same` alone requires both trees
to finish.

In the port, use the originals behind `Context`, `Deliver`, `Extensions`
and `Locals`. `Bridge` follows `EvalIr.run_from_with` to intercept
callbacks. Factor out that call case before adopting it. `Script.execute`
extends the statement loop for fallible writes and needs a separate
driver theorem if that interface moves into `RunWith`.
