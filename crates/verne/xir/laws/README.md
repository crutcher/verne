# laws: the laws of xir's translations, on lowering's output

This package checks [`xir`](../README.md)'s `embed` and `erase` on the code that
[`lower`](../../lower/README.md) makes: `erase(embed(c))` gives `c` back, field by field, and
`ir::well_formed` gives the same verdict on both. `xir`'s `lemmas/Embed.antt` proves both for every
`CodeInfo`; these laws check the code against the specs, on real code. A package of its own, since it
needs `lower`, which depends on `xir`, so as a test dependency of
`xir` it would be a build cycle ([PITFALLS](../../../../docs/PITFALLS.md)).

## What it checks

- **The run corpus** (`tests/conformance/run`, through [`corpus`](../../../rattle/corpus/README.md)'s
  runner, `RoundTrips`): every top-level statement of every program, lowered with no globals known,
  and each method body it defines. `the_corpus_lowers` checks that this is no empty check: the corpus
  lowers to more than 300 codes.
- **Generated programs** (`LoweredRoundTrips`): 2000 programs of
  [`lower_testing`](../../lower/testing/README.md)'s `program`, seed 1, each of which must lower to
  some code.

- **Eval's `XCode` roots** (#1692, `RunsAlike`, `GeneratedRunsAlike`): the same codes, from the run
  corpus and from 500 generated programs, each run after a round trip by `eval_ir_by` and directly by
  `eval_ir_x_by`, on both evaluators (`Root::Recursion`, `Root::Machine`): the same ending and the same
  output. `eval/lemmas/AgreeX.antt` covers the compatibility names and `Embed.antt` the round trip.

## Running it

```
bazel test //crates/verne/xir/laws:laws_test
```

A corpus failure prints `PATH: differs` and the `verify_that_why!` that failed, with both sides; a
generated one prints `property lowered_round_trips fails (seed 1, case K)`, the shrunk choices, the
program (`shown`), and the check that failed.

## How it is checked

- **Tests only.** The crate has no specs of its own. Its helpers (`lowered`, `round_trips`,
  `count_codes`) are proved to end and never to panic; what they say about `xir` is tested.
- Broken once on purpose (`isva` compared with its negation): every corpus program was reported with
  the failing check and both sides.
