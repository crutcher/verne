# Preserve the source program during lowering

Each patch applies from the worktree root, in numeric order. The tests
apply them to private copies under `EVAL_WORK`. They run Julia 1.14.0-rc1
with the options from `docs/frontier/rfc02/round-1227/check-an-image/env.sh`. Use only trusted programs.
They execute the real wrapper with `Export.script_inputs` in fresh Julia
processes. These tests cover the inputs to export, leaving image creation
and evaluation to separate checks.

## Give the helper a name

Run `nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round3/repairs/lowering/name.sh`.
The anonymous helper for `map(sources)` takes the program's first
closure name. The one-line test compares the untouched script with
native replay, then applies `01-name.patch` and compares again.

## Evaluate the statement already lowered

Run `nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round3/repairs/lowering/once.sh`.
After the first patch the second line of `two.jl` still prints #5 on
replay. Evaluating the source expression lowers it again. Patch 02
calls `Core.eval` on the lowered result. Each step is serialized before
execution and decoded only in the other process, after setup. Serializing
the code again in the first process can include the methods just defined
and cause redefinition warnings. The exporter's decoder also reads old
files. Use the same Julia version on both ends.

The test compares the names and both streams, exercises cross-statement
sharing with an array embedded by a macro, and checks the stdout and
stderr row in a newly exported image of `two.jl`. It does not evaluate
the image. The array probe checks sharing between literals. A reference
to a separate setup binding can still require a heap check.

Run `nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round3/repairs/lowering/real.sh` for the
corrected archive's C018, D0814 and D0815. This compares each native
wrapper to a fresh direct run. The earlier rc2 experiments in
`rfc02/round-1227`, folder `count-on-rc2`, supplied the two-line
witness and the idea of saving bytes. Here one serializer keeps the
object table across statements.

## Parse using the program's edition

Run `nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round3/repairs/lowering/edition.sh`.
The two mutually recursive types in `typegroup.jl` need the parser
selected by Main. Patch 03 passes that module to `Meta.parseall`.
Without it, replay treats `typegroup` as a variable and throws.
This test uses the new reader but the one-line source change also
applies by itself.

## Keep lowering warnings and writes in order

Run `nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round3/repairs/lowering/warnings.sh`.
Julia's `Meta.lower` disables warnings (rc1 `base/meta.jl` lines 275–276).
The file evaluator requests warnings with a location (`src/toplevel.c`
lines 907–917). Patch 04 requests them too. It captures output only while
lowering each statement and inserts a write immediately before that
statement. A mixed-stream expansion gets an explicit refusal because the
two files cannot establish the order within a single expansion.

The test uses the same synthetic filename `program.jl` in both runs so
the warning locations can be compared byte for byte. A literal invocation
on a file instead names its own path. C142 and C144 check both streams
separately and merged. C188 checks the warning before the exception.
A macro prints between two runtime writes. Another prints at the prompt.
The test also checks C144's newly exported result row against the two
reference streams. It never adds that row to an evaluation count.

The captured bytes are observations. Certifying this wrapper still needs
an independent comparison to the original program. These tests cover
ordinary synchronous writes to one stream during a successful expansion.
They give no guarantee for a custom logger, a macro that inspects its
stream or mutates runtime state, or a task writing after expansion.
