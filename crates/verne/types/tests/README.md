# types_tests: types' tests

These are the tests of [`types`](../README.md), Julia's types: the store, printing, hashes, subtyping,
specificity and unions, closed and open. They live in a package of their own (#3266) so that they are
proved on `types`' contracts alone. Inside `types`, the crate's `types.tests` proved the whole crate
again with them, twice under `bazel test`
([docs/CRATES.md](../../../../docs/CRATES.md), "Tests").

A test sees only `types`' public items. Three functions were private and are `pub` for their tests,
with their contracts unchanged: `gsearch::next_at`, `gspecific::ms_run` and `show::push_bits`.

The helpers that build types in a store (`put`, `tup`, `union`, `gput`, …) are
[`types_testing`](../testing/README.md)'s. A test that needs an empty store beside the builtin declarations
opens both with its `check_types` (#1214). One that declares types of its own calls `builtins()`, and so
does one whose proof needs to know that the store starts empty: `check_types` doesn't promise that.

## What it checks

One file for each module of `types`, `src/NAME_tests.rt` for `types::NAME`, so that a module that moves
to another crate (#3992) takes its file along; `src/store_tests.rt` is the crate's root. Most compare
with Julia 1.14's answers, which each file's header says how it got.

| Files | What |
|---|---|
| `store_tests`, `kinds_tests`, `layout_tests`, `flags_tests`, `type_of_tests`, `named_tests` | The store and the builtin declarations, a type value's kinds, layouts, `isconcretetype` and `isdispatchtuple`, `typeof` and a call's lookup types, `NamedTuple`s |
| `normal_tests`, `order_tests`, `show_tests`, `typehash_tests`, `valuehash_tests` | Normal unions and tuples, the order of a union's members, printing, `objectid` and `hash` of types and of values |
| `subtype_tests`, `specific_tests`, `meet_tests` | `<:` with ADR 0001's departures, `Base.morespecific`, `typeintersect` |
| `gstore_tests`, `gshow_tests`, `ghash_tests`, `gnormal_tests`, `gsettle_tests`, `gunion_tests`, `templates_tests`, `structs_tests` | Open types: their store, printing and hashes, substitution, type application, unions, instances of builtin names and of a program's structs |
| `gsets_tests`, `gmatch_tests`, `gsearch_tests`, `grefute_tests`, `genv_tests`, `gspecific_tests` | `<:` and specificity with variables: the guess, the search over unions, the refusals, the environment, `ms_run` and its asymmetry on a universe of pairs |

## Running it

```
bazel test //crates/verne/types/tests:types_tests_test
```

A failure prints the test's name and the `expect` log: each failed check's value and what was
expected.

## How it is checked

- **Tests only.** The tests are `#[cfg(test)]` code, proved on `types`' contracts; the package has no
  specs of its own but its limits (`specs/Allows.antt`).
- **Mutation testing:** `bun tools/typescript/src/mutants.ts types` runs every test under
  `crates/verne/types`, these included, against each mutant of `types`.
