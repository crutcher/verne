# cli_tests: cli's tests

These are the tests of [`cli`](../README.md), the command line's core. They live in a package of their own
(#4282) so that they are proved on `cli`'s contracts alone: inside `cli`, they made Rattle prove the whole
crate a second time ([docs/CRATES.md](../../../../docs/CRATES.md), "Tests").

A test sees only `cli`'s public items. `ending_at` and `report_body` are `pub` for them, with the contracts
that they had.

## What it checks

`src/tests.rt` checks, against Julia 1.14's answers where a text is shown:

- **The start:** the prelude runs clean, and a copy of its process runs a program as a new one does.
- **Reports:** the line of the statement that stopped a run, and the texts of uncaught errors, lowering
  errors, syntax errors and scope warnings; where a method of Base's says it is defined.
- **Sessions:** the evaluator option, `include`, `using`, what the host's binding is told and when, a write
  that fails, and foreign calls.

`src/module_free_tests.rt` asks `never_binds` (#4386) about real programs: `y = 1; f(x::Int64) = (x + 1; x); println(f(y))`
never binds Main's `+`, as its run shows too, and a program that binds it, hands a module on or enters a body that reads
one is refused. It asks `keeps_call` about programs that give `!=` a method: for `Int64`, which changes `1 != 1` and binds no
name, and for a struct of their own, which doesn't. One more changes what `coalesce(missing, 1)` gives and gets a yes: the same
method is picked, and what it calls in turn isn't asked.

## Running it

```
bazel test //crates/verne/cli/tests:cli_tests_test
```

A failure prints the test's name and the `expect` log: each failed check's value and what was expected.

## How it is checked

- **Tests only.** The tests are `#[cfg(test)]` code, proved on `cli`'s contracts. The package's one spec is
  its Allows table: the tests may do anything, as inside `cli`.
- **The programs' tests stay with them:** [`driver`](../driver) and [`verne`](../verne) have their own.

`src/stretch_tests.rt` runs calls of program functions with `eval::stretch`'s turns ahead and without (#2907): the same end (an exception
with its value), events and backtrace at every fuel and depth tried, methods chosen by changing types, what a loop changes as it runs, and that a loop whose
body only computes (also by `Core.Intrinsics`), calls, however many functions, writes fields, asks for types and makes immutable structs leaves fewer than 100 turns to the machine's own loop.
