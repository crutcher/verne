# Finite lookup and named import

Start with the [one-page rule](RULE.md). The [predictions](BEFORE.md) give the tests. This is a separate AnTT project. It leaves the shared definition alone.

## Reproduce

Run from the worktree root on this machine. The project mounts use the paths of this checkout, the first round and the local toolchain.

```sh
./docs/frontier/rfc02/round-1227/names/round3/check.jl
```

The launcher selects Julia 1.14.0-rc2 on core 17 at low priority. Its limit is 115 seconds.

Expect three installed test modules to pass. Warnings about undeclared bindings and conflicting imports are expected. Both orders of the split export give undefined, 1, undefined. The binder follows the later provider. Julia gives false in [small.jl](small.jl), keeps Base.+ in [partial.jl](partial.jl) and reads 2 in [hidden.jl](hidden.jl). Swapping the dependent imports gives 2 versus 1 in [swap.jl](swap.jl). The separate [tuple probe](bits.jl) runs under the repository’s 1 GB cap. Julia accepts both deep parameters.

Finally AnTT checks the project serially with the cache disabled. Its executable examples are equalities. They include the discrepancies at the lookup, import and type-application rows. All must check without holes. The Julia tests and AnTT equalities are separate checks. The connection between the programs and their operations on names is by inspection.

## Read the proof

| Files in [src](src/) | What they establish |
| --- | --- |
| Rule, Bridge | Convert the four tables to rows. Relate the old walk at any depth to a fold of those rows. Track a bare constant only down the initial alias chain. |
| Cover, Finite, Build | Each recursive target appears in a finite cover. Use structural induction on fresh extensions of the current path. Construct a reference traversal with its validity certificate. |
| Agreement, Band, Observe | Offer equality, source agreement, associativity and absorption of later repetitions. A comparison class can contain distinguishable representatives. |
| Plan, Invariant, Proof | Compare the unpruned fold with the two-mode traversal. A finished place has contributed its label and marked its successors. |
| Direct, Twice | Execute directly without constructing the reference traversal. The trace is the same. Each expansion consumes at least one of two available marks. |
| Mature, Lookup, Eventually | Every completed bounded search agrees. The new search finishes. A sufficient threshold for the old search exists. Only the proof uses it. |
| Reuse, Support, Change, Export | Rechecking visited rows suffices for reuse. Permuting the used modules preserves status and successful source. An extra export cannot remove a clash. |
| Import, Paths, Exact, Domain | Follow aliases to repetition. The two endpoint lookups finishing suffices for agreement with the old import row on events and stops. Edition 1.13 requires that no alias was ever installed at NOWHERE. |
| Region, Relink, Swap | The two endpoint searches cover all dependencies of a fixed import. Two successful requests can trade places if neither reads the other’s destination. |
| Ask, Partial | Collect missing facts about partial modules. Prove when they suffice. Show why even successful answers need the check when extending a saved image. |
| Cases | Query a saved image, run both pruning attacks and replay name operations from the rebinding tests. In the long replay all named imports use the new decision, then the definition reads the result. |
| Bits | Trace a separate cutoff through the actual type-application row. |

## Scope

The saved length image was made on rc1. The Julia checks use rc2. In the three-line example the test checks that only Base exports + among Main’s initial providers. It checks that P exports it afterwards. In the hidden conflict the test checks that all three fresh modules start with empty provider lists. Both reimport tests inspect the actual source of the final alias.

The operations consume fixed module numbers and spellings. Event comparison drops diagnostics and retains stop reasons. Lookup comparison drops the owner only on failure. The definition in this checkout still contains the old bound. The proof does not depend on edits in other worktrees.

The count concerns expansions during one lookup. It excludes table building, list scans and proof costs. An import can make several queries. Keep the cell address when caching a variable and read its contents when needed.

Ask.needs is an additional check for extending an image. It returns keys, possibly repeated, for which a provider should confirm the local binding and export bit. Collect these even after successful lookups. For every visited place without a local binding, ask about that place if its module is partial, and ask about every used partial module missing an export of the spelling. If a fact changes, fill it in and retry. If the provider cannot answer, stop. The theorem assumes only additions of missing bindings and exports at partial modules. The lists of providers, partial markers and known absences stay fixed. No provider service or image exporter is implemented here.

The layout case adds one field declaration in a fresh type to the saved length image. It supplies the value, including tuple types, as input to the row. It makes no claim that every earlier step of a translated Julia program reaches that row.
