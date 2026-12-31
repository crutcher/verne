# rowmerge's replays

Real pairs of commits on `main` from 2026-12-25, each replayed as the two parallel layers they were:
`NAME.base` is the file before either, `NAME.ours` after the first, `NAME.theirs` the second's change
without the first's, and `NAME.main` what `main` held once both had merged (by hand, in a merge batch).
`rowmerge.test.ts` checks that git's own merge conflicts on each, and that `rowmerge` gives `NAME.main`.

| Name | File | Ours | Theirs |
|---|---|---|---|
| `regressions` | `tests/difftest/types/regressions.txt` | `86f7259b` (#1590, PR #1623) | `d1b71ddc` (#1518, PR #1621) |
| `ledger` | `crates/verne/eval/PROOFS.md` | `596a696c` (#1539 layer 3, PR #1593) | `015aeb83` (#744 layer 1, PR #1540) |
| `edited` | `crates/verne/eval/PROOFS.md` | `283db550` (#940, PR #1059) | `a3af8dad` (#836, PR #1062) |

In `edited` the second layer changed a row the first sat beside: an edit by one side only, which the
merge row by row takes (#4444). Of 51 such pairs in the row files that day, git conflicted on all, and `rowmerge` resolved 48: 43 byte
for byte as `main` has them, 4 with the same rows in another order, and one that differs by a blank
line. It left 3, each an edit (#1742), before rows were merged against the base.

`twins` is made after #4452: `crates/verne/types/specs/Lemmas.antt`, both sides adding `pub mod Leaf`, one
at the end and one near the top. git merges that without a conflict; `twins.main` has it once, at ours' place.
