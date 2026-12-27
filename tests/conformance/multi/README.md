# Programs of more than one file (#2355)

Each folder here is one program: its `main.jl`, and the files it `include`s, at any depth under the
folder. It runs as `julia main.jl` from inside the folder. `regenerate.sh` records two expectations
beside `main.jl`:

- `main.out`: all that the run wrote to stdout;
- `main.err`: all that it wrote to stderr.

In both, the folder's path, in full or with `~` for the home directory, is written `DIR`, so
`in expression starting at DIR/lib/c.jl:2` names an included file. Each is then normalised by
`main.jl`'s `# compare:` header, as compare.ts reads it. The folder has no default modes, so a
program that ends in an error says `# compare: frames untraced` until Verne writes its stack trace
(#1699): `frames` keeps each frame in one of the program's own files (`DIR/…`, compare.ts's
`userFrames`), and `untraced` cuts the trace before comparing.

Two checks run each program, by both evaluators:

- `tests/conformance/run_check` (`multi.rt`, `multi_file_programs_run_as_julia`) runs it through
  `cli::session`, with a host that serves each include from the folder's files, embedded at build
  (the folder is `/DIR` to the session);
- `tools/typescript/src/binary_check.ts` runs the built `verne main.jl` from a copy of the folder.

Both also hold the status: 1 exactly when stderr reports an error, else 0.

A file the program includes that isn't in the folder is a `SystemError`, as Julia's `include` of a
missing file (`missing_file`).
