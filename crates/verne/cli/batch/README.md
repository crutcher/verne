# batch_unproved: many programs in one process

`batch_unproved` runs many Julia programs as `verne` would and gives each one's output. It makes Base's process once
and copies it for each program (#3230), so a count over thousands of programs doesn't pay for the start of each.
Its effects are the session's (`cli::session`), as `verne`'s with `VERNE_DEV=1`. It is unproved because nothing says that it does what
`verne` does, whose session is the proved one: use it to count, and `verne` for a verdict on one program.

## Running it

```sh
bazel build //crates/verne/cli/batch:batch_unproved
printf 'm /tmp/a.jl\nr /tmp/a.jl\n' | bazel-bin/crates/verne/cli/batch/batch_unproved
```

- **Input:** on standard input, a line for each program: `m PATH` runs it by the machine, `r PATH` by the recursive
  evaluator.
- **Output:** for each line, in order, `CODE OUT ERR` and a newline, then the program's OUT bytes of standard output
  and ERR bytes of standard error.

## How it is checked

It has no proof. `same_as_verne` runs seven programs, by both evaluators, through it and through `verne`: the exit
statuses and the bytes are the same, and no program sees what an earlier one bound or changed. Run a program by `verne`
before you claim something about it.
