# laws: the laws of passes, on lowering's output

This package checks [`passes`](../README.md) on the code that [`lower`](../../lower/README.md) makes:
`mark_tails` keeps each code's Julia meaning (`erase`), and a marked code runs as the unmarked one on
both evaluators while `tail_call` runs as `call` (#1696). `lemmas/Tails.antt` proves the first for every
code; the second is the run-level check of `Refines` as equality, whose proof is #3908's relation. A
package of its own, since it needs `lower`, which is to run the stage's passes (#1693): as a test
dependency of `passes` it would then be a build cycle ([PITFALLS](../../../../docs/PITFALLS.md)).

## What it checks

- **The run corpus** (`tests/conformance/run`, through [`corpus`](../../../rattle/corpus/README.md)'s
  runner, `MarkedRunsAlike`): every top-level statement of every program, lowered with no globals
  known, and each method body it defines, marked: its erased code is the unmarked one, and both runs,
  by `Root::Recursion` and by `Root::Machine`, end alike and print alike.
- **Generated programs** (`GeneratedMarkedRunsAlike`): 500 programs of
  [`lower_testing`](../../lower/testing/README.md)'s `program`, seed 1, the same way.
- **No empty check** (`the_corpus_has_tail_calls`): the corpus lowers to over 10,000 codes with over
  3,000 tail calls (13,723 codes, 71,715 statements and 4,518 tail calls on 2026-12-30).

## Running it

```
bazel test //crates/verne/passes/laws:laws_test
```

## How it is checked

The tests are the checks: a code whose erased form differs, or whose two runs end or print differently,
fails with the program's name and the first difference. `the_corpus_has_tail_calls` keeps the check
from passing on an empty corpus.
