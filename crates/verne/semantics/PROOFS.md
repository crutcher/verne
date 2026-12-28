# semantics: proof ledger

What `semantics` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `semantics.cli` | the `verne` binary's profile fits its stack (its calls' frames, at `CALL_FRAME_BYTES` each, take at most `stack_bytes`) and no layer bounds below the one before it (`parse_depth ≤ type_depth`) | proved: `cli` | |
| `semantics.difftest` | the drivers' profile does too | proved: `difftest` | |
| `semantics.testing` | the test runners' profile does too | proved: `testing` | |
| `semantics.profile-cli` | the binary's `Semantics` profile (#1688, `profile::cli`) holds `cli()`'s bounds unchanged, the recursion, tail calls off (RFC 13), and effects performed as told | proved: `cli` | `semantics.cli` |
| `semantics.profile-difftest` | the drivers' `Semantics` profile holds `difftest()`'s bounds, the recursion, tail calls off, effects kept | proved: `difftest` | `semantics.difftest` |
| `semantics.profile-testing` | the test runners' `Semantics` profile holds `testing()`'s bounds, the recursion, tail calls off, effects kept | proved: `testing` | `semantics.testing` |
| `semantics.reference` | ADR 0008's reference profile pins the values that must match Julia 1.14.0-rc2: tail calls off, the drivers' bounds, effects kept | proved: `reference` | `semantics.difftest` |
| `semantics.marks` | every function ends and never panics | proved: `marks` | |
