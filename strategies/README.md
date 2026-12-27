# Strategies for AnTT iteration

How to choose the next move when a trial (`bazel run //crates/GROUP/NAME:NAME.dev`) leaves goals or errors.
Each page is one reasoning strategy: the signal that calls for it, the move, why it works (what the
prover is doing), an example from this repository, and what to try when it doesn't work.

This is the layer above the other documents:
- [docs/PITFALLS.md](../docs/PITFALLS.md) lists mistakes that cost a cycle;
- the `verne` skill's proof idioms (`.claude/skills/verne/references/proofs.md`) list idioms, the syntax of a move;
- these pages say **which move to make, and in what order**.

Where a page needs an idiom or a pitfall, it links to it rather than repeating it.

## Find your signal

| What the trial says, or what you see | Start with |
|---|---|
| Any open goal, before writing anything | [Read before answering](read-before-answering.md) |
| New code will thread state through a recursion or loop (plan before writing it), a spec threads state, errors, context or output, or a goal says a run of steps keeps something | [Reach for the class hierarchy](reach-for-the-class-hierarchy.md) |
| `has goals that its tactic doesn't prove`, after an `if` or `match` | [Answer by branch](answer-by-branch.md) |
| Many goals across functions that all go through one spec function | [State each case once](state-each-case-once.md) |
| `prove a part of the goal as a lemma of its own, with fewer hypotheses in reach` | [Cut the search](cut-the-search.md), then [Choose what unfolds](choose-what-unfolds.md) |
| A fix in one crate breaks proofs in a crate downstream | [Choose what unfolds](choose-what-unfolds.md) |
| A crate proves slowly though every goal passes: `proof_steps.ts` shows a high failed-tactic share (`grind_qf ✗, grind ✓`, budget-outs) | [Choose what unfolds](choose-what-unfolds.md): a shut copy, its equations in the rule set |
| The goal is true, but a fact it needs comes from a library contract that the tactic can't see through | [Move the code toward the spec](move-the-code-toward-the-spec.md) |
| The goal needs a fact about a recursive spec function, for all inputs | [Induction goes in lemmas](induction-goes-in-lemmas.md) |
| Several goals with the same shape (one per clause, per branch, per function) | [Generate similar answers](generate-similar-answers.md) |
| Most of a lemma's clauses are `= absurd h`, one per impossible constructor pair | [Close impossible cases once](close-impossible-cases-once.md) |
| A new form looks like an existing one (a head, a builtin, a `-any` lemma) | [Copy a sibling, then audit it](copy-a-sibling.md) |
| The claim is right, but proving it would take far longer than it is worth now | [Check before proving](check-before-proving.md) |
| A test body or helper stays partial for a `while`, a worklist, a recursion or an untyped closure | [Loops become `for`](loops-become-for.md) |

## The loop these strategies serve

1. Run the trial and filter it (`| sed 's/\x1b\[[0-9;]*m//g' | grep -E '^error|^    goal'`).
2. Take the first error. A missing import or name comes before any goal.
3. Find its signal above, and apply the strategy.
4. Rerun. A strategy that doesn't shrink the error list within two or three trials is the wrong one:
   follow its "When it doesn't work" section.
5. When everything passes, build.

## Adding a strategy

When an iteration teaches a move that will recur, write it up here as a page of its own with the same
sections: **Signal**, **Move**, **Why it works**, **Example** (file and function, with the issue or PR),
**When it doesn't work**. Add its row to the table above. A one-off mistake belongs in PITFALLS
instead, and a bare idiom in the skill.
