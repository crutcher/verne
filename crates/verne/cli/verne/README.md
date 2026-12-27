# verne: run a Julia file

`verne FILE` runs a Julia file of M4's subset (#291): `Int64`, `Bool` and `nothing`, the builtins,
globals, comparison chains, `&&` and `||`, blocks, `print` and `println`. It prints what the program
prints, as `julia FILE` does, using [`cli`](..)'s `interpret`.

## Running it

```sh
bazel build //crates/verne/cli/verne:verne
printf 'x = 6\ny = 7\nprintln(x * y, x < y <= 8)\n' > /tmp/a.jl
bazel-bin/crates/verne/cli/verne/verne /tmp/a.jl
# 42true
```

- **Input:** the path of a Julia source file, and before it at most one option (#1566):
  - `--recursion`: calls run by the recursive evaluator, `eval_ir` (the default);
  - `--machine`: calls run by the machine (#921), which keeps its waiting callers on the heap, not
    on the native stack. The output, the report and the exit code are the same, proved (`cli`'s
    `interpret_trace_by`, by eval's `lemmas/Agree.antt`), and checked on the conformance programs;
  - `--budget N`: runs on the machine and stops before turn `N + 1` (#664), counted over the whole file, its
    calls and its `include`s ([below](#a-budget-of-turns)). `N` is a decimal number below 2^64. `--machine`
    may stand beside it; with `--recursion`, or without a proper `N`, it is a usage error;
  - `--help`, `-h`: writes the usage and these options to standard output, and exits 0.
- **Output:** on standard output, what the program prints. When it stops at an exception, a syntax
  error or a lowering error, then on standard error Julia's first line, `ERROR: LoadError: ` and
  `cli::report`'s text, such as `BoundsError: attempt to access Tuple{Int64} at index [2]`,
  `ParseError:`, or `not supported by verne yet` for what verne doesn't have yet. Then a line
  `in expression starting at FILE:LINE`. A lowering error's text is Julia's for its kind (#418). At a syntax
  error, the statements before it run first, as in Julia.
- **Development mode** (#2879): with `VERNE_DEV=1` in the environment, a run that fails is followed on
  standard error, after the report, by lines that start `verne dev: `: the evaluator that ran it; the
  exception it ended in, as Verne holds it (`Exception`'s `Show`: its variant and payload, such as
  `Unsupported(2500)` or `BoundsError(…)`), which the session tells the binding (`Teller::ended`); for a
  refusal `[RN]`, its row of [`tests/refusals/registry.tsv`](../../../../tests/refusals) (name, function,
  crate, the issues that lift it, and what it refuses), or which kind of refusal has no code yet; and the
  place of `in expression starting at`, with the first line of that statement, read from its file. For
  triaging refusals and failures (julia_tests, conformance diffs, fuzz shrinks): a run that doesn't fail
  writes nothing more, and with any other value, or none, the output is the default, rc1's, byte for byte.
  The lines are read from the report the binary has just written (`dev_note`) and from the ending the
  session tells the binding, which changes nothing it is told (`Teller::ended`'s contract), so the
  effects' proofs stand; the registry is embedded at build time (`//tests/refusals:refusal_registry`).
  Verne's own frame trace (the Julia function and `file:line` of each waiting call) isn't recorded yet:
  no evaluator keeps its frames when an exception unwinds them.

  ```sh
  $ VERNE_DEV=1 verne a.jl
  ERROR: LoadError: not supported by verne yet [R2500]
  in expression starting at /tmp/a.jl:2
  verne dev: evaluator: recursion
  verne dev: exception: Unsupported(2500)
  verne dev: refusal R2500 eval.eval.base_value.export (eval::base_value in eval; lifted by #101, #30): a name Base or Core exports that Verne holds no value for (…)
  verne dev: at /tmp/a.jl:2: r = Ref(1)
  ```
- **Exit code:** 0 when the program finishes; 1 on an exception, a syntax or lowering error, a file
  too large, a failed read or write, or no file named (`ERROR: usage: verne [--machine | --recursion | --budget N] FILE`);
  3 when the budget is spent. Julia exits 1 on an error too.

## A budget of turns

```sh
$ cat a.jl
println("start")
while true
end
$ verne --budget 1000 a.jl
start
ERROR: verne budget spent
$ echo $?
3
```

A turn is one step of the machine: one lowered statement, the way into a method or back out of it, or the
answer to a foreign call. All of them count, in every call and every included file, so a program that never
ends is stopped, however it loops. What it printed before the cut is written. An end on turn `N` counts as
the end, also an error's. The cut isn't a Julia exception, so no program can catch it. The same file gives the
same cut on every machine, until Verne lowers it to other statements.

**A turn is not a time.** One builtin is one turn, however long it works: `print("v" ^ 16777216)` writes 16 MiB
in one. Parsing, lowering, the prelude and reading files cost no turn. So programs that you don't trust need a
limit of time and memory too.

What is proved about a cut is in [the machine's design](../../../../docs/design/machine.md#one-budget-over-a-file).

## How it is checked

- **Tests** (`src/main.rt`, #1189): `home_tags` gives no tags for a path under a directory that doesn't
  exist, whatever `HOME` is; the development mode's lines name a refusal's registry row and the place
  (#2879). The tests are unconfined, as the host is, so they return their verdicts. `binary_check.ts`
  runs every other check without `VERNE_DEV`, and checks the development mode on the `reports` and
  `unsupported` programs: the same stdout and status, and stderr the default's followed only by
  `verne dev: ` lines, each refusal code with its exception and its row.
- **Proved never to panic,** and memory safe: every function is `#[never_panics]`, and the build
  checks them.
- **What it does is `cli::session`'s** (#313): a pseudo-main with no IO, proved to give every effect
  of a run (the bytes for stdout and stderr, then the exit status) from the arguments and the file
  read. `main` only reads the arguments, the working directory, and the file
  `cli::session::wanted_file` names (by its absolute path, as Julia opens it, #487), and which of
  that path's prefixes is `HOME` (`home_tags`, for the `~` form), and performs
  the effects in order, each as soon as `cli::session::run_file` tells it (`perform`, through `Writes`,
  its binding, #921). `perform`'s contract (`Performed`, #664) says so of the exit status, with a budget too. On either evaluator a program's output is written while it runs, each write before
  the program's next step: the machine pauses after each event, and the recursion (the default) tells each
  step's output as the step ends. A write that fails (a closed pipe) ends the process with status 1 at
  once (`exit_group`), even inside a statement that never ends. Whether effects are performed as they
  are told is the `cli` `Semantics` profile's effect mode (`semantics::profile::cli().effects`, #1688): `Eager`;
  under `Collect`, `perform` would keep them all and write them at the end. It writes nothing to stderr: Julia
  1.14.0-rc1 raises `IOError` (EPIPE) at the `println`, which a program can catch, and if it isn't,
  reports it and exits with status 1. Whether verne should do the same is a decision on #921. That `main` does so is by reading it and by `tools/typescript/src/binary_check.ts`, which runs
  this binary on the conformance programs byte for byte; it isn't a proof, since `main` is
  `#[unconfined]` (`std::fs::read` is, and Rattle has no confined stderr yet, #556).
- **The native stack:** the interpreter recurses along a node's arguments, and a file's top level is
  one node, so `main` runs the session on a thread with a 1 GiB stack (`thread::join_with_stack`),
  reserved, not used until needed (#310). 2,000,000 statements run (in 31 s, with 2 GiB of memory);
  presubmit runs 300,000. The stack is outside every theorem (SPEC.md). With `--machine` a program's
  calls don't use it (90,000 nested calls take 74 MB, not 364 MB), but parsing and lowering still
  recurse along a node, so both evaluators run on the big stack.
- **Tested:** by the conformance programs (#292), against `julia`'s output and exit code.
