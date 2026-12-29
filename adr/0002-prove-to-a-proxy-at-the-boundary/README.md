# 0002: Prove to a proxy at every boundary with the outside world

- **Status:** Accepted, 2026-12-23
- **Decided by:** the maintainer

## Context

Verne's proofs stop where its code meets something it doesn't control: the operating system, Rattle's
standard library, a host runtime. Sometimes the outside piece can't be claimed the way we need. Rattle's
std has no confined stderr, so a `main` that writes to fd 2 can't state what it opens (#556). Leaving
such code unclaimed, or waiting for the outside fix, stops the proof short of the system's edge.

## Decision

At each boundary with an external system, Verne defines a **principled common proxy interface** that
states what Verne needs from that world, and **proves its code against the proxy**. The real system is
then reached through **a single host** for the proxy: a thin wrapper, accepted **by inspection** and
backed by **aggressive tests** that run it against the real system.

- **The proxy is data and a spec.** Effects and events are values (`Write(fd, bytes)`, `Exit(status)`,
  #367's trace), and the code that produces them is proved, total and free of I/O.
- **One proxy per kind of boundary,** shared by every caller, not one per call site.
- **The host is as small as it can be:** it reads its inputs, performs the proxy's effects in order, and
  does nothing else. Its tests compare it with the proxy's meaning on real inputs (for the binary, byte
  for byte).
- **Gaps outside are filed, not waited on:** an issue labelled `upstream-rattle` (or the external
  project's equivalent) records what would let the host itself be claimed. Closing that gap is an extra
  beyond this decision, never a blocker for it.

## Consequences

- **The proof reaches the system's edge.** What remains unproved is the host alone, and it is small
  enough to read in full.
- **The proxy is the formal semantics of the external world** that Verne relies on, stated once. It is
  also the surface over which that world can vary: another host for the same proxy retargets Verne, to
  WASM, or to a memory-hosted environment inside another language's process, without touching the
  proofs.
- **Each boundary is a case** in this folder: the proxy, its host, the host's tests, and the upstream
  gap if there is one.

## Cases

| Case | Boundary | Proxy | Host |
|---|---|---|---|
| [0001](0001-verne-binary.md) | `verne FILE` and the OS | `cli::session` (pseudo-main) and its effects, with foreign calls answered by the `cli` profile's platform (`platform::Reference`, ADR 0010) | `cli/verne`'s `main` |
| [0002](0002-test-host.md) | a test's output and status | `testkit`'s `Log` and `Failure` | `Log::finish` |
| [0003](0003-bench-clock.md) | a benchmark program and the monotonic clock | `bench::session` (`ask` and `tell`) | `bench`'s `host` |
| [0004](0004-fuzz-binary.md) | a fuzz binary and the OS | `fuzz`'s `options` and `session`, and its `Effect`s (but for `running`) | `fuzz::host` |
