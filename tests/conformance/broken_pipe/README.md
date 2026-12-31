# Writes that fail

Each program runs with its stdout a pipe whose reader has closed, so that every write to stdout fails:
Julia's `uv_write` throws `IOError("write: broken pipe (EPIPE)", -32)` (#3371, #2416). Its `.err` file
is all that `julia FILE` writes to stderr then (Julia 1.14.0-rc2, from `../regenerate.sh`, which makes
the pipe), by the folder's default comparison modes, `paths frames untraced`, as `reports/`' are
([`../compare_defaults.txt`](../compare_defaults.txt)).

Verne's side is the failing binding (`eval::binding::Failing`, `Failing::new(Stream::Stdout, EPIPE)`):
each write to stdout fails with that code. That is its regime, `bd.fails_by` (its keep is `bd.failing`,
#3910), which its `tell` is proved to keep. The claims below are theorems under it, in
[`../run_check/proofs/BrokenPipe.antt`](../run_check/proofs/BrokenPipe.antt): a step told through it,
heeded, whatever replies it was given, throws rc2's `IOError("write: broken pipe (EPIPE)", -32)` exactly
when it writes to stdout, and the binding stays as it was, so each later write fails the same way
(`broken-pipe-told`, from eval's `tell_trace`). eval's tests run it on both evaluators
(`a_failed_write_throws_io_error`). Lowering runs these programs from source through it, heeding its
answers (`advance_told`, #3370), on both evaluators, and checks that each ends in the exception its
`.err`'s first line names (`broken_pipe_runs_end_as_rc2_reports`, in
[`../run_check/src/broken_pipe.rt`](../run_check/src/broken_pipe.rt)). The whole report is the binary's
(#3372): it heeds its binding's replies (`cli::session::step_heeded`), and `binary_check.ts` runs it on
each program, by both evaluators, with stdout the same broken pipe, and checks that its stderr is the
`.err` file and that it exits 1.

- `uncaught.jl`: a failed `println` in a function, uncaught, ends the run with the `IOError`.
- `caught.jl`: each failed write is caught as any exception is, with rc2's type, code and message.
