# Discover once and compare against one fresh Julia call

I expect the global snapshot guard to miss the counter inside a
helper's code in `hidden.jl`. The toy should see 1, then the native
call should see 2. If isolated, both should see 1 and the image must
contain a cell starting at 0. A nonzero starting cell, a disagreement
that still writes an image or a changed global getting past the guard
would rule this out.

Run `nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round3/repairs/isolated/run.sh` from
the worktree root for the before and after comparison. The test
follows the helper's literal reference into the exported heap. It
also requires refusal for a changed global, a mixed batch, an exception
and a script whose output depends on its process ID. Run separately
with `--stack` to apply all nine repairs and export the archived D0988
example. It must emit exactly `true` and `false` on separate lines
and keep the exporter's driver private.

The patch applies after `../start/start.patch`. In a patched tree,
append `--isolated` to `export.jl --batch PROGRAM.jl OUTDIR`. Use a
fresh destination. Omitting the flag keeps the existing batch mode.

In this mode the single test runs once under discovery. The toy
calls its watcher before stepping a statement (`toy.jl:604–611`).
At the first statement of each pre-existing method, the watcher
calls `ran` to retain its code and literal cells. Waiting until
discovery ends would capture the incremented counter. The process
skips both the native replay in `try_out!` and the loop in `settle!`.
The exporter still runs its own library probes.

A fresh Julia loads the same file and invokes the sole test once.
It records the result type and raw bits, plus the two captured byte
streams, in a private file. Any child output outside the captured
call, missing report, failed child or disagreement stops the export.
Both processes check the original writable global roots. Only a
normal return of nothing, Bool, a fixed-width integer, Char or an
IEEE float is supported. Partial traces, extra probes and forced
comparisons are excluded.

This is a comparison of two runs on trusted, repeatably loaded code.
It makes no claim of agreement with the definition or coverage of
all state. The toy may still miss dependencies, including state
behind a host call. Use the independent image reader separately.

For the hidden counter alone, the test also checks `Counter.antt`.
It finds the literal through the method's name and first statement.
Starting from the resolved `t001`, the definition returns 1 and changes
the cell from 0 to 1 without host requests. This is a separate replay
with ordinary dispatch. It does not certify which method Julia chose.
Pass `--no-cache` instead of `--stack` for a cold proof of this example.
