# What a linker can forget

**Four tables suffice to look up names and choose future imports in the written definition.** At each world keep the effective local binding, export bit and explicit absence bit of each (module, spelling), plus each module’s **ordered** list of plain `using`s. The absence bit distinguishes a known miss from a gap in a partial image. Keep history separately for warnings and for who closed a circle.

This gives a useful swap rule. Fix both ends of two named imports, their import modes and destination editions. Give them distinct, fresh destinations. Fresh means no local binding or just a weak `global x`. Exclude self-imports. Each completed request installs the requested edge, even if its source is missing.

If both orders complete, **final bindings and successful sources agree, even when the imports point at each other**. Every common sequence of later fixed imports emits the same events, with the same stop and reason if one occurs. As usual, the absence marker `NOWHERE` can be a synthetic source but never the importing module. Intermediate worlds, diagnostics and owners of missing names are outside the rule.

## Why the next import agrees

*Proved* in [Tables](./src/Tables.antt). `append` checks table merging against concatenation of logs. `correct` preserves exact lookup at every depth, including ambiguity and incomplete images. [Updates.old](./src/Updates.antt) preserves a saved prefix under arbitrary extension. A world fixes the binding. The contents of its cell can still change (*read*, [Globals](../../definition/src/Globals.antt) 268–300).

*Proved* in [Solver.exact](./src/Solver.antt). Without the log, the solver gives the actual `import_row` events or exact stop reason. Only warning text is dropped from the row’s answer. [Fresh.diamond and after_swap](./src/Fresh.antt) prove the swap and the continuation via [Events.future](./src/Events.antt). Edition 1.13 can keep an earlier source. Two tests matter.

1. **Does a successful search fail when the destination is forbidden?** Search from the proposed source both ways. *Proved*, `Updates.splice`. The forbidden search predicts lookup at the destination after installing a real edge, allowing one extra step to follow it. The actual limit stays 20.
2. **Does the explicit chain reach the destination?** Follow it without stopping at remembered closers. *Proved*, [Linking.erase](./src/Linking.antt). A closer can hide only a destination on a cycle in the replay of imports alone. If the cycle survives, the rule already accepts a replacement there. If a declaration broke it, the search reaches a definition or exhausts its depth limit. Blocking the destination kills any such success. Either way the closer cannot change the choice.

*Proved* in [Examples](./src/Examples.antt). Let A import missing D.X, then B import A.X. Import B.X back into A. Both searches find nothing, so only the chain detects the return. Define D.X as 11 later. A sees 11 in 1.13 and nothing in 1.14. Conversely, if B gets 11 by plain `using A`, a second exporter of 11 can change whether A keeps its source. The first test detects that alternative. In the fresh mutual case even a later upgrade has the same event but a different warning bit.

## Where order shows through

*Proved* in [Files](./src/Files.antt) for both editions, *ran* in rc2 in edition 1.13. File one in A imports its parent’s Base.Base as X. File two in the parent binds Base to D. D defines Base as itself and has Y. Both destinations are fresh. Is Y defined in X? **False** in that order, **true** in reverse. Resolving the source module is a read (*read*, [Loading](../../definition/src/Loading.antt) 155–178). This loader already asks the destination’s edition.

*Ran* in rc2 and rc1. A and B export closed types equal by `===` with distinct binders. Does the chosen type have A’s outer variable? Plain `using A` then `using B`, and the reverse, give **false, true**. *Proved*, [Order.ab and ba](./src/Order.antt) give **true, false** from hand-supplied constants through the definition’s using, read, field and equality rows. This is a candidate discrepancy beyond the nine. Departure 4 covers explicit imports (*read*, [DEPARTURES](../../names/DEPARTURES.md) 16). The translation from source is unproved.

*Ran* the [reproduction commands](./README.md#reproduce). AnTT checked all 251 declarations without cache, rejections or holes. In the old-world example rc2 gives false/true by default and false/false with strict deprecations. The theorem concerns the definition.

**First step.** Build a persistent view per visible prefix. It needs stable module numbers and ordered uses. Supply the destination edition with each request. Compare `solve` against the row before appending events. A different event or stop on the same tables and request would refute the implementation. Retain the diagnostic path. Test binder identity before changing which equal constant wins.
