# 0011: The tree evaluators are plain reference implementations, and never optimize

- **Status:** Accepted, 2026-12-26; its last consequence amended 2026-12-31 (#3852)
- **Decided by:** the maintainer, 2026-12-26: "The eval tree evaluator should not optimize code; it
  exists to define explicable reference implementations. The goal is inspectability of reading the
  implementation." Asked whether the same holds for lowering's `reval`, the maintainer answered "Both
  tree evaluators".
- **Builds on:** [0008](../0008-fidelity-contract/README.md) (Verne refines one reference profile)

## Context

Verne has two tree evaluators. Neither is a path that programs run on for speed:

- **eval's tree evaluator** (`eval::run` and `eval::eval`, `crates/verne/eval/src/eval.rt`, specified
  in `crates/verne/eval/specs/Eval.antt`) runs `ast`'s `Expr` directly. It is the independent
  reference: eval's difftest runs its generated programs on it against Julia, and lowering's front
  proof (`crates/verne/lower/proofs/Front.antt`) relates `reval` to it.
- **lowering's `reval`** (`crates/verne/lower/src/reval.rt`, specified in
  `crates/verne/lower/specs/Reval.antt`) runs resolved code as a tree. Lowering's refinement theorem
  (`crates/verne/lower/proofs/Refine.antt`) proves the lowered code against it.

Both are what the other evaluators and their proofs are judged against. A reader learns from them
what a program means. A cache, a fast path or a clever data structure would make that harder to
read, and would need its own proof that it changes nothing, in code whose whole worth is that it is
obviously right.

There is also a timing rule, below. It is about when; this decision is about where, and it does not
expire.

## Decision

1. **No optimization in either tree evaluator.** No caches, fast paths, specializations, memo
   tables, precomputed indices or clever data structures, in the code or in the spec. Each step is
   written the way the semantics reads.
2. **Readability outranks speed.** When a change to a tree evaluator is reviewed, the question is
   whether it is clearer to read. A slower form that reads more plainly is preferred.
3. **Speed belongs elsewhere:** in `eval_ir`, in the machine (`Root`'s `Machine`, #921; frontier
   RFC 02), and in later JIT work (frontier RFC 10). Their proofs of agreement with the tree
   evaluators are what let them be fast.
4. **It is permanent.** Unlike the timing rule, it holds after the language features are complete.
5. **Sharing a step is allowed.** A tree evaluator may call a step that other evaluators share, as it
   calls `run_builtin` today, and as #2813 would have it call `eval_ir`'s method runner (#2748's option
   A). The shared step may be as fast as its own owner needs; the tree evaluator's own code around the
   call stays plain.

## The timing rule: a working rule, not part of this decision

While scoping refusals to foreign calls (#2479), the maintainer said: "we probably won't be
implementing optimization while the language features are incomplete". That is a working rule about
timing, for the whole of Verne: speed work in `eval_ir`, the machine or a JIT waits, as a rule of
thumb, until the language features are complete. It is softer than this decision, and it ends.

The two are distinct. When the language features are complete, the timing rule lapses and speed work
may begin, in the places decision 3 names. Decision 1 still holds then: the tree evaluators stay
plain.

## Consequences

- eval's and lower's READMEs point here, from their tree evaluators' sections.
- docs/META_CYCLE.md's hooks have a row for a change to a tree evaluator: check it against this
  decision, and move an optimization to `eval_ir` or the machine.
- A layer that makes a tree evaluator faster, for a test that takes too long, makes the test smaller
  or moves it to `eval_ir` instead.
- The tree evaluators speak to the outside by the binding's own operations (`tell`, `hear`, `world`), and
  run under any two bindings, one for effects and one for foreign calls, as the machine does (`run_under`,
  `reval_under`). They know nothing of what stands behind a binding, so their steps read the same whether it
  is eval's `Listed`, with replies recorded beforehand (#3710, #3844), or a live world. A tree evaluator
  still opens no file and calls no library by itself.
  - *Amended 2026-12-31 (#3852).* Until then this said that they run under `Listed` only and serve no live
    world. A tree under recorded replies can only be compared with a run that is already over; under the
    host's own bindings it can stand in for the machine in the same session, and is judged there. Decision 1
    is untouched: a binding is a parameter, no optimization.
