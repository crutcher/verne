# eval_tests: eval's tests

These are the tests of [`eval`](../README.md), the interpreter: its builtins called directly,
`eval_ir` on hand-built `CodeInfo`, the process's modules, the foreign-call binding, NamedTuples,
pointers, reflection and what Main sees by name. They live in a package of their own (#3266) so that
they are proved on `eval`'s contracts alone. Inside `eval`, the crate's `eval.tests` proved the whole
crate again with them, twice under `bazel test` (once for the build's checks, once linked for the
harness): about 175 s and 140 s on a busy machine, for even one small test file
([docs/CRATES.md](../../../../docs/CRATES.md), "Tests").

A test sees only `eval`'s public items. The few that were `pub(crate)` and that tests call
(`builtins::arity_thrown`, `eval::named_call`, `pointers::objref`,
`reflect::atomic_order`) are `pub`, with their contracts unchanged.

## What it checks

Each file's header says what it checks, against Julia 1.14's answers where a value is printed:

| File | What |
|---|---|
| `src/builtins_tests.rt` | The builtins called directly: tuples, ranges, indexing and iteration, the intrinsics, strings and characters, parsing, rounding, big integers, as Julia answers |
| `src/eval_ir_tests.rt` | `eval_ir` on hand-built `CodeInfo` shaped as Julia lowers M5's forms: globals, loops, each way a run ends, methods, types and structs, handlers, the machine against the recursion, the binding's events, marks |
| `src/modules_tests.rt` | Modules the program made (#2353): the table, the builtins on a module, a user module's globals, `module … end` |
| `src/marks_tests.rt` | Which changes a mark of a body notices, and which calls may use it (#3952), against programs that 1.14.0-rc2 answers differently after the change |
| `src/foreign_tests.rt` | The foreign-call binding's requests, replies and refusing bindings (ADR 0010), allocation by counting, a version's number asked of the binding |
| `src/named_tuples_tests.rt` | A NamedTuple's builtins (#2044) and how it prints |
| `src/pointers_tests.rt` | Core's `Ptr{T}` (#3380): a pointer's integer, its printing, `jl_value_ptr`, `pointerref` and `pointerset` |
| `src/reflect_tests.rt` | A closure's printed name (#1578), and rc2's table of memory orders |
| `src/seen_tests.rt` | What Main sees by name (#2844) |

## Running it

```
bazel test //crates/verne/eval/tests:eval_tests_test
```

A failure prints the test's name and the `expect` log: each failed check's value and what was
expected.

## How it is checked

- **Tests only.** The tests are `#[cfg(test)]` code, proved on `eval`'s contracts; the package has
  no specs of its own.
- **Mutation testing:** `bun tools/typescript/src/mutants.ts eval` runs every test under
  `crates/verne/eval`, these included, against each mutant of `eval`.
