# Two visits suffice

**Keep one extra bit per place.** A lookup can carry a notice about missing data, or be on a path that suppresses it. A visible visit covers both modes. A suppressed visit covers only itself. Mark before descending. A later direct path may upgrade a suppressed visit. Within one lookup no place needs a third expansion.

[The whole rule on one page](./round3/RULE.md) uses the four tables from round one. It also decides named imports. Neither search has a numeric limit.

*Proved* in [Lookup.exact and terminates](./round3/src/Lookup.antt). For every event log, forbidden path, module, spelling and depth where the old lookup finishes, the new lookup gives exactly the same answer and the same source on success. This includes aliases, partial images, replaced bindings and distinguishable representatives of equal constants. The diagnostic owner on failure is outside the claim.

*Proved* in [Finite](./round3/src/Finite.antt), [Twice](./round3/src/Twice.antt) and [Eventually](./round3/src/Eventually.antt). Every recursive target comes from an import or export event. Add the root. Each descent consumes a fresh place from that finite set. Each expansion spends at least one of two marks. The proof also constructs a depth beyond which **all** old searches for this query agree. The new rule never asks for that depth. The count covers traversal of one query, excluding eager plan construction, list scans and proofs. An import may make several queries.

## Why the winner survives

*Proved* in [Band](./round3/src/Band.antt) and [Proof](./round3/src/Proof.antt). Write offers in depth-first order. Parentheses do not matter and **X Y X gives exactly X Y**. Swapping X and Y can still change the selected binder. When a place returns, every enabled child has been marked in the required mode. A covered visit either meets an ancestor, which both searches skip, or a finished place. Its offer has already contributed and every child would skip. Induction gives equality of the whole answer.

*Proved* in [Domain.exact](./round3/src/Domain.antt). For a named import with module paths already resolved, it suffices that the old source and destination lookups finish. The new rule then gives the same events and stops. For edition 1.13, no earlier alias can have been installed at the synthetic module `NOWHERE`, even if later replaced. Warning text is separate.

*Ran* [one command](./round3/README.md#reproduce) on one core. Three unchanged Julia rc2 test modules passed. *Proved* in [Cases](./round3/src/Cases.antt). Both prior attacks give the right answer, including binder 4. The saved length image distinguishes a successful lookup from a gap. The 19-relay variant with the new import decisions restores **1** in both editions. These are operations on names with supplied module numbers. Translation from source is unproved.

## Laws worth keeping

*Proved* in [Export](./round3/src/Export.antt). Reorder or duplicate plain uses with all other tables fixed. The comparison class, successful source and failure kind survive. Adding an export can create a clash but can never cure one. An explicit import can. *Ran* Julia’s split export example in both provider orders. Both give undefined, 1, undefined. Its ambiguous-source test recovers 2 after an explicit import.

*Proved* in [Reuse](./round3/src/Reuse.antt). Change the world arbitrarily. If the visited rows still agree outside the forbidden set, the exact answer survives. **Build a cache that records those rows**, including the ordered eligible edges and partial-image checks on misses.

*Proved* and *ran* an unrelated surprise. One more tuple changes a type application into a TypeError in the definition. Julia accepts both. See [proposals](PROPOSALS.md).
