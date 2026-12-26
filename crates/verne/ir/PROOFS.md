# ir: proof ledger

What `ir` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `ir.well_formed` | `well_formed` is the IR's well-formedness predicate | proved: `well_formed` | |
| `ir.blocks` | `block_ranges` cuts the code into basic blocks, a partition, as Julia's `compute_basic_blocks` | proved: `block_ranges` | |
| `ir.blocks-julia` | the blocks are Julia 1.14's | checked: `cuts_basic_blocks_as_julia_does` | |
| `ir.catches` | `catches` gives each block's catch block: the target of an `enter` that ends it (#2091), whose virtual edge from outside `preds` records as Julia's `compute_basic_blocks` does | proved: `catches` | `ir.blocks` |
| `ir.handlers-julia` | a `try`'s statements are judged, and cut into blocks, as Julia 1.14 lowers and cuts `f() = try g() catch; h() end` | checked: `judges_and_cuts_handlers` | |
| `ir.numbered` | `numbered` gives the code lowering makes, its labels and temporaries numbered | proved: `numbered` | |
| `ir.avoiding` | `avoiding` is `specs.avoiding`: the statements reachable from the entry without passing `j` | proved: `avoiding` | |
| `ir.ssa_ok` | `ssa_ok` is `specs.ssa_ok`: an SSA use of an earlier statement that has a value and dominates the use | proved: `ssa_ok` | `ir.avoiding` |
| `ir.avoiding-sound` | every mark of `specs.avoiding code j` is a statement that a path from the entry reaches without passing `j` (`Reach`) | proved: `avoiding-sound` | |
| `ir.avoiding-complete` | every statement that a path reaches without passing `j` is marked by `specs.avoiding code j` | proved: `avoiding-complete` | |
| `ir.dominates-paths` | `specs.dominates` is dominance over paths: for `1 ≤ i`, `dominates code j i` holds exactly when no path from the entry reaches `i` without passing `j` | proved: `no-path-dominates` | `ir.avoiding-sound`, `ir.avoiding-complete` |
| `ir.marks` | every function ends and never panics, but those that state an exemption with its reason (`#[partial]` for a printer or a test, `panics_only_if` for an abort by design); a caller's proof uses both | proved: `marks` | |
