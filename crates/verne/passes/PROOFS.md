# passes: proof ledger

What `passes` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `passes.tail_at` | `tail_at` is `specs.tail_at`: RFC 13's walk from the call, bounded by the body's length | proved: `tail_at` | |
| `passes.tail_sites` | `tail_sites` is `specs.tail_sites`: the statements where `tail_at` holds, in order | proved: `tail_sites` | `passes.tail_at` |
| `passes.tail_at-shapes` | on RFC 13's `lowered.out` shapes, `tail_at` finds the adjacent pair and a join (tail), and refuses a value through a slot, a call's value used by a call, a `leave`, a `GotoIfNot`, a global store and a cycle of `goto`s | checked: `shapes_of_lowered_out` | `passes.tail_at` |
| `passes.tail_at-sound` | RFC 13's `trivial-suffix`: if `tail_at x p`, the caller resumed at `p + 1` with a carrier holding `v` reaches `returned v` within `length x` moves, each going on with no throw, changing only its own frame, with no process change and no event | open: #4063 | `passes.tail_at` |
| `passes.marks` | every function ends and never panics, but those that state an exemption with its reason (`#[partial]` for a test); a caller's proof uses both | proved: `marks` | |
