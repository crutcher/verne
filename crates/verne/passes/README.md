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
| `tail_at(x, p)` | Whether statement `p` (from 1) of `x` is a call in tail position, equal to `specs.tail_at`: a call whose value goes to `%p`, after which the walk from `p + 1`, bounded by the body's length, meets only moves of a carrier of the value (`%q = x`), `goto`s, and then a `return` of a carrier. Anything else (a call, a store to a slot or a global, `GotoIfNot`, `enter`, `leave`, `new`, a kind of the stage's own) ends the walk: not tail. Linear in the body. |
| `tail_sites(x)` | Every statement of `x` that `tail_at` finds, in order, equal to `specs.tail_sites`. |
| `mark_tails(x)` | The pass (#1696), equal to `specs.mark_tails`: each call where `tail_at` holds on `x` becomes `XStmt::TailCall`, keeping the statements after it; the rest as it is. It moves every statement and copies none. Its proofs: `erase (mark_tails x) ≡ erase x`, and `SoundTails` (`lemmas/Tails.antt`). |
| `Enabled`, `compile(e, x)` | The registry (the maintainer on #3687, Q6): one off switch a pass (`Enabled { mark_tails }`), and `compile`, equal to `specs.compile`, which runs each pass of `specs.pipeline` that is on, in order. A host sets the switches from its `Semantics` (`mark_tails` only with tail calls on) and from what core semantic work has turned off, so a pass can be disabled without waiting for its rework. `none_enabled()` makes the stage the identity. |
| `Carrier` | Where the call's value is known to be (`specs.Carrier`): an SSA value. Not yet a local slot: a frame too short for a slot loses its write, and the read after it throws `UndefVarError` where a tail call would have returned the value, so slots wait for a proved frame shape (#1697). |

The specs (`specs/Lib.antt`) give the walk as RFC 13's table: `walk_step` for one statement, `tail_walk`
for the bounded walk, `call_carrier` for the call statement's own carrier.

### Exported lemmas (`lemmas/Tails.antt`, #1696)

`Rattle.passes.specs.Lemmas.Tails`.

| Lemma | Says |
|---|---|
| `erase-mark_tails` | `erase (mark_tails x) ≡ erase x`: the pass keeps the code's Julia meaning. While a `tail_call` runs as its call, `Refines` is equality. |
| `mark_tails-sound` | RFC 13's `SoundTails`: on Julia code, every `tail_call` of `mark_tails x` sits where `tail_at` holds on its Julia meaning. |
| `compile-none`, `erase-compile` | With no pass on the stage is the identity; whichever are on, it keeps the code's Julia meaning. |
| `mark_with-flag`, `flags_from-at`, `stmt_at-suc` | The steps: a tail call was marked by a `true` flag at its place, and the flag at a place is `tail_at` there. |

## What is proved, and what is open

`PROOFS.md` is the ledger. `tail_at` is proved equal to its spec. The semantic claim, `tail_at-sound`
(RFC 13's `trivial-suffix`: from the statement after the call, with `%p` holding the callee's value `v`, the
caller returns `v`, changing only its own frame, or ends at a limit of the evaluator), is proved in
[`eval`](../eval) (`eval.tail_at-sound`, `lemmas/Tails.antt`), which runs code and depends on this crate. That a marked code runs as the unmarked one is stated against eval's pass relation `Passes`
(#3908, PR #3928), as `mark_tails-passes`, open until it lands (equality while `tail_call` runs as
`call`); [`laws`](laws) checks it on the run corpus and on generated
programs, on both evaluators, with `erase`'s equality, which is proved.

## How it is checked

- Every function is proved equal to its spec, and `lemmas/Tails.antt` proves `mark_tails` keeps the
  code's Julia meaning and is sound (`PROOFS.md`).
- `passes_test`: `tail_at` and `mark_tails` on the shapes of RFC 13's `lowered.out`.
- [`laws`](laws): on the run corpus and on generated programs, marked code keeps its meaning and runs
  alike on both evaluators.

```
bazel test //crates/verne/passes/...
```

## Pitfalls

- **`tail_at` reads the code as it is.** A `TailCall` already in the code ends the walk (it is no Julia
  statement), so run `mark_tails` once, on Julia code, last in the pipeline: a rewrite after it must keep
  every `TailCall` sound or erase them and mark again (RFC 13, "Pass ordering").
- **Statements are numbered from 1**, as `xir`'s `stmt_at` numbers them; `tail_at x 0` is false.
