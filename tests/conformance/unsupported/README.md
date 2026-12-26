# Programs Verne must refuse (#5)

Each `X.jl` here is a valid Julia program, which Julia 1.14 runs without error. It uses something
that Verne doesn't support yet. `X.refused` is what Verne must give for it: the status line
`not supported by verne yet`, then what the program printed before that. A refusal that names what it
refuses has the name after the status, as a foreign call no environment binds does (#2083): `not supported
by verne yet: foreign call `jl_getuid``. A refusal at a site that names itself has its code (#2544),
`not supported by verne yet [R4]`, which `tests/refusals/registry.tsv` ties to the issues that lift it. A wrong answer or another
error fails the test (`run_check`'s `refuses_what_it_cannot_run`), so a gap shows as a refusal,
never as a result.

Each program's header names the open issue whose work would lift it, on a line of its own,
`# Lifted by: #N` (several, or an epic, may be named). The folder measures the gaps (#1784): when an
issue is filed for a refused feature, a small program for it goes here. `bun
tools/typescript/src/unsupported.ts` prints the tally by issue, which the feature-order review reads.
Its `--check`, a static presubmit step, fails when a program cites no issue, or when every issue it
cites has closed: a program whose gap closed runs, and moves to `run/`, where Julia's output is
expected.

A program may say which issue will lift its refusal, in a comment line of its own, `# Lifted by: #N`
(#2057): `grep -l 'Lifted by: #N' *.jl` then lists what moves to `run/` when #N lands.

`regenerate.sh` checks that Julia runs each program without error.
