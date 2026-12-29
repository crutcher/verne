# 0002/0001: `verne`'s binary

- **Boundary:** the operating system: the command's arguments, the working directory, the home directory,
  one file read, writes to fd 1 and fd 2, the exit status.
- **Proxy:** `cli::session` (`specs/Session.antt`), the pseudo-main: a proved, total function with no
  I/O whose result is every effect of `verne FILE` (`Write(fd, bytes)`, `Exit(status)`), and
  `cli::session::wanted_file`, the one file it reads (#567). Ledger rows `cli.session`,
  `cli.wanted_file`: proved. A program's foreign calls (`ccall`) are answered inside the proxy by the
  binding of the platform the `cli` profile names (`semantics::profile::cli().platform`, ADR 0010,
  #2481): today only `platform::Reference`, rc1's answers on Linux x86-64, under its proved contract.
- **Host:** `crates/verne/cli/verne/src/main.rt`'s `main`: it reads its arguments and that file, then
  performs the effects in order; it picks the foreign binding by the profile's platform (`binding`),
  with the OS host part (empty until a capability entry is bound). Accepted by inspection. Its one
  addition, off by default, is the development mode (`VERNE_DEV=1`, #2879, the maintainer's on
  2026-12-26): after a failed run's report it writes `verne dev: ` lines read from that report (the
  evaluator, a refusal code's registry row, the statement's first line) and the uncaught exception as
  Verne holds it, which the session tells its binding through `Teller::ended`, proved to change nothing
  the binding is told. It is outside the proxy's meaning; with the mode off, the output is the proxy's,
  byte for byte.
- **Tests:** `tools/typescript/src/binary_check.ts`, in presubmit: every conformance program through the binary,
  byte for byte against the proxy's meaning. A planted wrapper bug made 24 of 47 differ. Ledger row
  `cli.binary`: checked.
- **Upstream gap:** Rattle's std has no confined stderr, so the host can't also be claimed with `Kept`
  and `OpensOnly` (#556; ledger row `cli.binary-claimed`, open). An extra, not a blocker (#313).
