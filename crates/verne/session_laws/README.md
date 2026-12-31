# session_laws: laws about whole sessions of single programs

What the binary does with one program, from its source text to its status, computed in the kernel. The sessions are
[`cli`](../cli/README.md)'s (`specs/Session.antt`), the process is the value `P` of [`prelude_laws`](../prelude_laws/README.md).
The crate has no code: its lemmas are served as `Rattle.session_laws.specs.Lemmas.*`.

**Use it when** a law speaks of one program that the binary runs, so its proof computes with the lexer, lowering and the
evaluator.

**Not for** a law of every program: that computes nothing, and stands in `cli`'s lemmas (`EveryProgram`).

| Module | What it holds |
|---|---|
| [`UnusedSum`](lemmas/UnusedSum.antt) | `f(x::Int64) = (x + 1; x)`, then `f(1)` (#4391). With `passes`' `unused-ints` between lowering and the evaluator `f`'s body has no `x + 1` (`sum-goes`), and the session's effects, its report and its status are the same (`same-run`), whatever is told them; no premise is left. The binary runs no such pass yet: `ran_by` is a definition, and `lower`'s `rest-same` says that it is the binary's run where the pass changes nothing. |

`every-program` says the same of every program with a pass that asks first. `UnusedSum` has what it can't say: that for this
program the answer is yes, and that a sum goes.

A proof here opens `parsing` and `running` (`lower`'s `lemmas/Opened.antt`) in place of the names of single definitions.

## Pitfalls

- **State a law of `base_process` and compute from `P`** (`base-is` joins them): a `refl` about `base_process` runs all of Base.
- **Keep each statement's process a name** (`with_f`), and open it only in the proof that computes with it.

## How it is checked

Everything here is proved, with no premise. That the session is the binary's is `cli`'s contract.
