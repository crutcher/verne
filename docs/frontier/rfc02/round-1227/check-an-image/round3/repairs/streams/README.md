# Keep Julia runtime warnings in the right row

Prediction before the first run. A conflicting import in
`docs/frontier/rfc02/round-1227/check-an-image/cases/warn.jl` will leave the unpatched exporter's second
row empty and send the warning to the outer stream. A call writing
through Julia's own stream will already work. I expect setting the
runtime's stream handles to the same descriptors as the Julia streams
to recover the warning exactly once. Any lost, duplicated or reordered
byte, or any output attributed to a silent neighbour, defeats the fix.

From the repository root, run
`nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round3/repairs/streams/run.sh`. Append
`--stack` to apply all the adjacent binder, start and lowering repairs
first. The driver creates a private copy in `EVAL_WORK`. It applies
`streams.patch` there using paths from the repository root. Each
reference call runs in a fresh Julia 1.14.0-rc1 process. Both output
streams are checked byte for byte in the `--alone` rows and the
`--batch` image labels, including silent calls beside each writer.

## Why the warning escaped

rc1 prints a conflicting import through `jl_printf(JL_STDERR, ...)`
(`src/module.c:1546–1547`). This stream can retain the file handle
from startup, even when the exporter redirects descriptor 2. The
patch uses Julia's own helper in `base/stream.jl:1286–1292` when the
exporter installs plain files. The runtime then writes synchronously
through descriptors 1 and 2 (`src/jl_uv.c:743–778`). The existing
per-call redirection now covers the runtime too. This is specific
to the plain, single-threaded batch host and that release of Julia.

## A host choice that changes the answer

In `order.jl`, the second entry writes a line to stderr, triggers a
conflicting import and writes another line. The following two shell
forms give different orders on this machine. After sourcing
`docs/frontier/rfc02/round-1227/check-an-image/env.sh`, run

```sh
file=docs/frontier/rfc02/round-1227/check-an-image/round3/repairs/streams/order.jl
err=$(mktemp "$work/order.XXXXXX")
julia_rc -e 'include(ARGS[1]); t002()' "$file" 2>&1 >/dev/null | cat
julia_rc -e 'include(ARGS[1]); t002()' "$file" 2>"$err" >/dev/null
cat "$err"
```

The pipe and the exporter's plain files give left, warning, right.
Redirecting native Julia to a regular file gives warning, left, right.
Julia has a buffered IOStream there. The yardstick also redirects to
temporary files (`yardstick/yardstick.py:31–36`). Record which host
the theorem models. Keep that separate comparison with the outside run.

The repair covers synchronous runtime output after the plain streams
are installed. It leaves lowering, delayed writes, arbitrary C stdio
buffers, setup and cross-call state to their own checks. A caller
requiring isolation still needs one fresh process per entry.
