# semantics: proof ledger

What `semantics` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `semantics.cli` | the `verne` binary's profile fits its stack (its calls' frames, at `CALL_FRAME_BYTES` each, take at most `stack_bytes`) and no layer bounds below the one before it (`parse_depth ≤ type_depth`) | proved: `cli` | |
| `semantics.difftest` | the drivers' profile does too | proved: `difftest` | |
| `semantics.testing` | the test runners' profile does too | proved: `testing` | |
| `semantics.profile-cli` | the binary's `Semantics` profile (#1688, `profile::cli`) holds `cli()`'s bounds unchanged, the recursion, and tail calls off (RFC 13) | proved: `cli` | `semantics.cli` |
| `semantics.profile-difftest` | the drivers' `Semantics` profile holds `difftest()`'s bounds, the recursion, and tail calls off | proved: `difftest` | `semantics.difftest` |
| `semantics.profile-testing` | the test runners' `Semantics` profile holds `testing()`'s bounds, the recursion, and tail calls off | proved: `testing` | `semantics.testing` |
| `semantics.reference` | ADR 0008's reference profile pins the values that must match Julia 1.14.0-rc2: tail calls off, and the drivers' bounds | proved: `reference` | `semantics.difftest` |
| `semantics.no-transform` | every profile has no optimizer transform on (#4054), beside tail calls off (each profile's `optimizer` clause: `cli`, `difftest`, `testing`, `reference`) | proved: `cli` | |
| `semantics.on` | a transform's switch is `ph.on` (none exists yet, so it is off) | proved: `on` | |
| `semantics.enabled` | whether a consumer is on is `ph.enabled`: the tail move by `tail.on`, a transform by its switch | proved: `enabled` | `semantics.on` |
| `semantics.planned` | whether an analysis may run is `ph.planned`, and so it is always-on or an enabled consumer reaches it (`planned-only`, `lemmas/Phases.antt`) | proved: `planned` | |
| `semantics.at-exit` | whether the evaluator must find an analysis's result is `ph.at_exit_has`, and that is planned (`at_exit-planned`) | proved: `at_exit` | `semantics.planned` |
| `semantics.marks` | every function ends and never panics | proved: `marks` | |
