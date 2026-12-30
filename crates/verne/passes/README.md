# passes: the compiler stage's passes

The passes of Verne's compiler stage (RFC 13, epic #1690, layer 4, #1695): analyses and rewrites of
[`xir`](../xir)'s code, run after lowering and before an evaluator. It is a crate of its own, as RFC 13
decided, so no pass lives in the parser or in lowering, and lowering stays a faithful port of Julia's.
The first pass is the tail-position analysis, `tail_at`; `mark_tails`, which makes a `tail_call` node
where it holds, is the next layer (#1696). RFC 06's inference is to become an analysis pass here.

**Use it when** you need to know where a body's tail calls are, or to run a pass of the stage.

**Not for** the relation a pass preserves: that is #3908's (eval, the E-plan's pass relation, #3687),
which every pass here proves, so passes chain.

## What it offers

| Item | What it is |
|---|---|
| `tail_at(x, p)` | Whether statement `p` (from 1) of `x` is a call in tail position, equal to `specs.tail_at`: a call whose value goes to `%p` or a local slot, after which the walk from `p + 1`, bounded by the body's length, meets only moves of a carrier of the value (`%q = x`, `slot = x`), `goto`s, and then a `return` of a carrier. Anything else (a call, `GotoIfNot`, `enter`, `leave`, a global store, `new`, a kind of the stage's own) ends the walk: not tail. Linear in the body. |
| `tail_sites(x)` | Every statement of `x` that `tail_at` finds, in order, equal to `specs.tail_sites`. |
| `Carrier` | Where the call's value is known to be (`specs.Carrier`): an SSA value or a local slot. |

The specs (`specs/Lib.antt`) give the walk as RFC 13's table: `walk_step` for one statement, `tail_walk`
for the bounded walk, `call_carrier` for the call statement's own carrier.

## What is proved, and what is open

`PROOFS.md` is the ledger. `tail_at` is proved equal to its spec. The semantic claim, `tail_at-sound`
(RFC 13's `trivial-suffix`: from the statement after the call, with a carrier holding `v`, the caller
reaches `returned v` within the body's length of moves, each changing only its own frame), is open
on #1695.

## How it is checked

- Every function is proved equal to its spec (`PROOFS.md`).
- `passes_test`: `tail_at` and `tail_sites` on the shapes of RFC 13's `lowered.out`.

```
bazel test //crates/verne/passes:passes_test
```

## Pitfalls

- **`tail_at` reads the code as it is.** A `TailCall` already in the code ends the walk (it is no Julia
  statement), so a pass that marks must run once, on Julia code (RFC 13, "Pass ordering").
- **Statements are numbered from 1**, as `xir`'s `stmt_at` numbers them; `tail_at x 0` is false.
