# 0010/0006: A foreign call halts or runs; on the machine, a run goes through a request record

- **Status:** Decided by the maintainer on #2479 (2026-12-26, issuecomment-8103539661). Built by #2479's
  layer 3a (the request record and both evaluators answering with the refusing model) and layer 3c (any
  binding's model).
- **Amends:** case 0002's "eval never calls a binding" and its "the driver calls `resume(k, reply)`":
  the recursion calls the binding in place, and the machine serves its own request record.

**At a foreign call, both evaluators have exactly two outcomes.**

1. **Halt.** An unwinding stop that carries its state: an operand that can't be read, "not
   implemented", or a refusal. Nothing resumes it, and it is never answered later. The machine could
   keep its stack and answer a halted call, but that is ruled out: halting for an error and deferring to
   an oracle are different things.
2. **Run.** The call goes through the effect binding.
   - **The recursion** calls the binding directly, which answers in place: returned, threw, or (with
     #2484) re-enter for a callback.
   - **The machine** pushes a "please call this" request record on top of its stack. The move that finds
     it on top makes the same binding call and replaces the record with the reply. The record holds all
     a server needs (the request, and where the reply's value goes in the activation below), so a later
     scheduler can serve the records of many green threads. No scheduler is built.

**In the spec** (`crates/verne/eval/specs/EvalIr.antt`):

- `s_step`'s foreign clauses read the operands and yield `s_ask q dst`.
- Both evaluators answer by one definition, `answered fa q dst`, over any binding's model `fa`. The
  recursion's `run_control` uses it in place. The machine's `moved` pushes `Pending` (the record,
  `State.pending`), and the drivers' `turn` serves it by `serve`, which spends no fuel: the statement
  spent its unit. `move` never sees the binding.
- `lemmas/Agree.antt`'s `ask-case` proves the two agree: one recursion step is two machine turns. The
  agreement (`s_eval_ir_in_with-agrees`, `agree-under`) holds for every model and starting state, with
  the same ending and the same binding's state after.
- The binding's own state stays behind the binding (case 0003). Only the drivers carry the model, as
  `Machine × S`.
- **In the code** (layer 3c), the binding is a second parameter, `env: &mut F` with `F: Foreign`, beside
  `obs: &mut O`, not decision 1's one `E: Observer + Foreign`: the two traits have no laws relating one's
  operation to the other's ghost, so with one object eval could not show that hearing an event leaves the
  binding's state alone, or that a call leaves what was heard. A host with one object for both can pass
  two borrows of its parts (asked on #2479).
