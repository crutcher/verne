# Proof idioms that work here

Read this when writing or repairing a proof in this repository. Which move to make next, given what a
trial says, is in [strategies/](../../../../strategies/README.md): an index by signal, one page per
strategy. Below are the idioms those moves use.

- **Answer by branch:** `elim known.if-x.branch [ | inl way ↦ .. | inr way ↦ .. ]`, with each arm's
  facts as `way.STEP.FIELD`.
- **Typed steps:** `let s : a ≡ b = grind (facts) in ..`. When `grind` can't see through a power or
  `limb_weight`, give the value as a typed fact.
- **One catch-all for the cases that are all alike:** AnTT checks a catch-all clause's body once for
  each case it covers. So a law over a pair or triple of an enum needs only its diagonal clauses, and
  then `f x y = refl` or `f x y z h k = absurd cc` (`crates/verne/base/proofs/Impls.antt`, #681). A spec
  that is `false` or `none` for all but one constructor ends in `f other = false`.
- **`equal_clones` fits a byte slice's `to_vec`/`clone`** (spill 039). A `Vec<Vec<u8>>`'s `to_vec`
  deep-clones, which is `AreClones`, not `Equal`: return a borrow instead of a copy.
- **A `split_first`/`split_at` result in a `match`** (spill 040): give `grind` the call's `ensures`
  fact and the arm's `in-Some.is`. Transporting `Gets` by `subst` needs its element type by hand.
- **Zero products:** split on the factor and use `mul-pos`; `grind` won't.
- **Bit patterns with large constants:** spell out the fields and `rw (sign, field, digits) refl`.
- **Write decisions without short circuits** (`|`, `&` on `bool`) when the contract states a formula.
- **A test-only crate whose test code needs invariants** puts that code outside `#[cfg(test)]`, so the
  proofs can name it (see `tests/conformance/lexer/check`).
