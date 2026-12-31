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
  - `--machine`: calls run by the machine (#921; the default since #2847), which keeps its waiting
    callers on the heap, not on the native stack;
  - `--recursion`: calls run by the recursive evaluator, `eval_ir`. The output, the report and the exit code are the same, proved (`cli`'s
    `interpret_trace_by`, by eval's `lemmas/Agree.antt`), and checked on the conformance programs;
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
  too large, a failed read or write, or no file named (`ERROR: usage: verne [--machine | --recursion] FILE`).
  Julia exits 1 on an error too.
- **With the stdlib** (#2967): `//crates/verne/cli/verne:verne_lib` is this binary with Julia's
  pinned stdlib (`//bazel/julia:stdlib`, fetched by Bazel: [bazel/julia](../../../../bazel/julia/README.md))
  in its runfiles, for `bazel run` and checks that run the binary. The binary itself keeps the name
  `verne`, since its crate's name is its target's. A `using` loads packages from `VERNE_STDLIB` when it
  is set, else from the first runfiles tree that has `_main/bazel/julia/stdlib`: `RUNFILES_DIR`'s (under
  `bazel run` and in tests), then `ARGV0.runfiles` beside the binary as it was run, so
  `bazel-bin/crates/verne/cli/verne/verne_lib FILE` finds it too (`stdlib_dir`). A binary found through
  `PATH`, or the plain `verne`, has none and needs `VERNE_STDLIB`.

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
  the effects in order, each as soon as `cli::session::step_heeded` tells it (`perform`, through
  `Writes`, its binding, #921). On either evaluator each event a program makes is told to the binding as
  it is made (lower's `advance_told`), so its output is written while it runs. A program's write that
  fails (a closed pipe) is the binding's reply, which the program heeds (#3370 item 4): it throws
  `IOError` where the write was made, as Julia 1.14.0-rc2 does (`IOError("write: broken pipe (EPIPE)",
  -32)`), which a program can catch, and if it isn't, it is reported and the process exits with status 1.
  A write of the session's own (the report) that fails ends the process with status 1 at once
  (`exit_group`). That effects are performed as they are told is the binary's choice of binding
  (#2415): `Writes`, where the drivers and tests give the collecting one; that its replies are the
  OS's is accepted by inspection; what the session does under them is `session::step_heeded`'s
  contract (#3686), proved given `ss.FileKept` (#3941). That `main` does so is by reading it and by `tools/typescript/src/binary_check.ts`, which runs
  this binary on the conformance programs byte for byte; it isn't a proof, since `main` is
  `#[unconfined]` (`std::fs::read` is, and Rattle has no confined stderr yet, #556).
- **The native stack:** the interpreter recurses along a node's arguments, and a file's top level is
  one node, so `main` runs the session on a thread with a 1 GiB stack (`thread::join_with_stack`),
  reserved, not used until needed (#310). 2,000,000 statements run (in 31 s, with 2 GiB of memory);
  presubmit runs 300,000. The stack is outside every theorem (SPEC.md). On the machine (the default) a program's
  calls don't use it (90,000 nested calls take 74 MB, not 364 MB), but parsing and lowering still
  recurse along a node, so both evaluators run on the big stack.
- **Tested:** by the conformance programs (#292), against `julia`'s output and exit code.
- **Finding the stdlib** (#2967): `stdlib_test` (`stdlib_test.sh`) runs `verne_lib` on `using LibUV_jll`,
  which loads LibUV_jll and Libdl, with the stdlib found in `RUNFILES_DIR`, by an absolute and a relative
  `ARGV0`, and checks that a `VERNE_STDLIB` with no packages is refused (R4101).
