# Writes that fail

Each program runs with its stdout a pipe whose reader has closed, so that every write to stdout fails:
Julia's `uv_write` throws `IOError("write: broken pipe (EPIPE)", -32)` (#3371, #2416). Its `.err` file
is all that `julia FILE` writes to stderr then (Julia 1.14.0-rc2, from `../regenerate.sh`, which makes
the pipe), by the folder's default comparison modes, `paths frames untraced`, as `reports/`' are
([`../compare_defaults.txt`](../compare_defaults.txt)).

Verne's side is the failing binding (`eval::binding::Failing`, `Failing::new(Stream::Stdout, EPIPE)`):
each write to stdout fails with that code. eval's tests run it on both evaluators
(`a_failed_write_throws_io_error`). These programs are checked through Verne once a run from source
heeds its binding's answers: lowering's heeding run (#3370, part 2b) and the binary's bound write
(#3372), whose stdout `binary_check.ts` can make the same broken pipe.

- `uncaught.jl`: a failed `println` in a function, uncaught, ends the run with the `IOError`.
- `caught.jl`: each failed write is caught as any exception is, with rc2's type, code and message.
