# Finite lookup and named import

Start with the [one-page rule](RULE.md). The [predictions](BEFORE.md) give the tests. This is a separate AnTT project. It leaves the shared definition alone.

## Reproduce

Run from the worktree root on this machine. The project mounts use the paths of this checkout, the first round and the local toolchain.

```sh
nice -n 19 taskset -c 17 timeout -k 2s 115s /opt/julia-1.14.0-rc2/bin/julia -O1 --startup-file=no --threads=1 --depwarn=error docs/frontier/rfc02/round-1227/names/round3/check.jl
```

Expect three installed test modules to pass. Warnings about importing undeclared names are normal. Both orders of the split export give undefined, 1, undefined. The separate tuple probe runs under the repository’s 1 GB cap. Julia accepts both deep parameters. Finally AnTT checks this project and its dependencies serially with the cache disabled. The executable examples are equalities, including the mismatch on the deeper parameter. They must all check with no holes.

## Read the proof

| Files in [src](src/) | What they establish |
| --- | --- |
| Rule, Bridge | Compile each place in the four tables to a row. Relate the old walk at any depth to a fold of the rows. Track a bare declaration only down the initial alias chain. |
| Cover, Finite, Build | Each recursive target appears in a finite cover of the graph. A finite cover gives structural induction on fresh extensions of the current path. Compile a traversal and its validity certificate. |
| Agreement, Band, Observe | Offer equality, source agreement, associativity and absorption of later repetitions. Reordering preserves a comparison class, which can contain distinguishable representatives. |
| Plan, Invariant, Proof, Twice | Compare the unpruned fold with the two-mode traversal. A finished place has contributed its label and marked its successors. Each expansion consumes at least one of two available marks. |
| Mature, Lookup, Eventually | Every completed bounded search agrees. The new search finishes. A sufficient threshold for the old search exists. The threshold is used only in the proof. |
| Reuse, Support, Change, Export | Rechecking visited rows suffices for reuse. Permuting the used modules preserves status and successful source. An extra export cannot remove a clash. |
| Import, Paths, Exact, Domain | Follow explicit imports to repetition. The two endpoint lookups finishing suffices for agreement with the existing import row on events and stops. Edition 1.13 needs the reserved marker condition from round one. |
| Cases | Look up a saved image, run the two attacks and replay the operations on names from Julia’s rebinding tests. In the long replay all named imports use the new decision, then the definition reads the result. |
| Bits | Trace an unrelated cutoff through the definition’s actual type-application row. |

## Scope

The operations consume fixed module numbers and spellings. These proofs address neither evaluation of module paths nor translation from Julia. The event comparison drops diagnostics and retains stop reasons. The lookup comparison drops the owner only on failure. The definition in this checkout still contains the old bound. The proof does not depend on edits in other worktrees.

The count concerns expansions in the traversal. It excludes table building, list scans, constructing a proof, and any cost of evaluating a full path tree eagerly. Use delayed children or an explicit stack in an engine. Demand only the blank field along the initial aliases. A cached binding of a variable identifies the cell. Read its contents when needed.

The separate layout case extends the declarations of the saved length image with the corresponding one-field declaration. It supplies its value, including tuple types, as input to the row. It does not claim that an earlier step of a translated Julia program reaches this row without stopping.
