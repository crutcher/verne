# lower_tests: tests of `lower`

The tests of the [library](../), in a package of their own: inside of the crate, Rattle proved the whole
crate again for them (#3266). Here it proves them on the crate's contracts.

## What it checks

The lowering tests check the shapes of desugared trees, generated names, closures
and the IR of Julia programs. They compare the lowered run with the tree evaluator
on generated programs, including the bytes printed.

`module_free_tests.rt` checks the premises of eval's `lemmas/Unread.antt` for a real
run (#4386): `f(a, b) = a + b; println(f(1, 2))` from Base's process never binds Main's
`+`. It compares the outcomes and the output of the run without the bodies that read a
module, not the whole process.

## Running it

Run `bazel test //crates/verne/lower/tests:lower_tests_test`. The runner names the failing
test and prints its diagnostics. Look up that function in the named module
under `src/`.

## How it is checked

Rattle checks the tests against the library's contracts. The runner checks
the examples. Passing them does not establish agreement with Julia on all inputs.

## Replaying a generated failure

The runner runs the four parts of `lowering_agrees_with_the_tree_evaluator`
in turn. Each checks 500 programs in four parallel batches of 125. The
kept cases have a test of their own. Together the batches use every case
of the original run with seed 1, in order within each batch.

A failure gives the batch seed and the case within that batch. Use that
seed with `check::case_seed` and the printed case to reproduce its stream,
or add the printed shrunk stream to the kept cases in `src/lower_tests.rt`.
