# passes: the analyses and rewrites after embedding

The passes of ADR 0013's `AnalyzerPhase` and `OptimizerPhase` (#4054, layer 5, #4061): analyses and
rewrites of [`xir`](../xir)'s code, run after `embed` and before an evaluator. It is a crate of its own,
as RFC 13 decided, so no pass lives in the parser or in lowering, and lowering stays a faithful port of
Julia's. The design is `docs/design/phase-reification.md`.

The first analysis is the tail-position analysis, `tail_at`. Its result is a fact
(`XCode.facts.tail_position`, xir), never a statement kind: an analysis that only licenses an
evaluator's choice is a mark (the design, section 5). The analysis manager (`require`, `apply`,
`AnalyzerPhase::run`, `OptimizerPhase::run`, `prepare`) is layer 6 (#4062); `TailPositionAnalyzerPass`
and `SoundTails` over the fact are layer 7 (#4063). RFC 06's inference is to become an analysis here
(E4, #3914).

**Use it when** you need to know where a body's tail calls are.

**Not for** the relation a pass preserves: that is eval's `Passes` (#3908, the E-plan, #3687), which
every transform here is to prove, so passes chain.

## What it offers

| Item | What it is |
|---|---|
| `tail_at(x, p)` | Whether statement `p` (from 1) of `x` is a call in tail position, equal to `specs.tail_at`: a call whose value goes to `%p`, after which the walk from `p + 1`, bounded by the body's length, meets only moves of a carrier of the value (`%q = x`), `goto`s, and then a `return` of a carrier. Anything else (a call, a store to a slot or a global, `GotoIfNot`, `enter`, `leave`, `new`) ends the walk: not tail. Linear in the body. |
| `tail_sites(x)` | Every statement of `x` that `tail_at` finds, in order, equal to `specs.tail_sites`: the result the tail-position analysis is to store (layer 7). |
| `Carrier` | Where the call's value is known to be (`specs.Carrier`): an SSA value. Not yet a local slot: a frame too short for a slot loses its write, and the read after it throws `UndefVarError` where a tail call would have returned the value, so slots wait for a proved frame shape (#1697). |

The specs (`specs/Lib.antt`) give the walk as RFC 13's table: `walk_step` for one statement, `tail_walk`
for the bounded walk, `call_carrier` for the call statement's own carrier.

## What is proved, and what is open

`PROOFS.md` is the ledger. `tail_at` and `tail_sites` are proved equal to their specs. The semantic
claim, `tail_at-sound` (RFC 13's `trivial-suffix`: from the statement after the call, with a carrier
holding `v`, the caller reaches `returned v` within the body's length of moves, each changing only its
own frame), is open on #4063.

## How it is checked

- Every function is proved equal to its spec (`PROOFS.md`).
- `passes_test`: `tail_at` on the shapes of RFC 13's `lowered.out`.

```
bazel test //crates/verne/passes/...
```

## Pitfalls

- **Statements are numbered from 1**, as `xir`'s `stmt_at` numbers them; `tail_at x 0` is false.
- **A slot is no carrier** (#1697): `x = f(n); return x` is not a tail call until a frame's shape is
  proved.
