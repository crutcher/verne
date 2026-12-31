# lower_tests: tests of `lower`

The tests of the [library](../), in a package of their own: inside of the crate, Rattle proved the whole
crate again for them (#3266). Here it proves them on the crate's contracts.

## What it checks

The lowering tests check the shapes of desugared trees, generated names, closures
and the IR of Julia programs. They compare the lowered run with the tree evaluator
on generated programs, including the bytes printed.

## Running it

Run `bazel test //crates/verne/lower/tests:lower_tests_test`. The runner names the failing
test and prints its diagnostics. Look up that function in the named module
under `src/`.

## How it is checked

Rattle checks the tests against the library's contracts. The runner checks
the examples. Passing them does not establish agreement with Julia on all inputs.
