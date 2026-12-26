# 0010/0002: A foreign call pauses eval; a refusal is an outcome of its own

- **Status:** Decided by the maintainer on #2479 (2026-12-26). Its pause is refined by case 0006: a
  foreign call halts or runs, the recursion calls the binding in place, and the machine serves a request
  record. Built by #2479's layer 3 (eval's step
  yields `Ask`) and layer 4 (the cli's driver answers it).
- **Amends:** decision 1's steps 3 and 4 (eval "calls the binding": it no longer does) and decision 4's
  last point (the machine "doesn't pause at a request for now": it now always does).

**A foreign call pauses eval.**

- Eval's step for a `foreigncall` or `foreignglobal` reads its operands, builds the `Request`
  (`crates/verne/eval/specs/Foreign.antt`), and yields `Ask(request, k)`: the request, and how the run
  goes on (`k`, a continuation as data: in the code, where the reply's value goes).
- The **driver** (the cli's runner, a Wasm host, a test's recorder) asks its binding and calls
  `resume(k, reply)`. Eval never calls a binding, and no binding is a parameter of eval's step.
- Both of eval's evaluators yield `Ask` from the one activation step, as they yield a call into a body
  today, and their drivers answer it.
- A host that answers later (a Wasm host awaiting JavaScript) needs nothing more: the pause is already
  the shape of the step.

**The replies** are `Returned(value) | Threw(exception) | Refused(why) | Reenter(f, args)`.

- `Returned`'s value goes where `k` says. `Threw`'s exception is thrown as a Julia exception.
- `Reenter(f, args)` is C calling back into Julia (`jl_toplevel_eval_in`, `jl_apply_generic`): the driver
  runs `f(args...)` on eval, under the same binding, and answers the original request with what that run
  gives. It is added with its first entry (#2484).

**A refusal is an outcome of its own, modelled on the far side.**

- A binding with no entry for a request answers `Refused(why)` (no such entry, a computed pointer, the
  wrong signature). Eval ends the run as not supported, naming the entry, and `try` doesn't catch it.
- This is for foreign calls only. Verne's own "not supported yet" refusals stay inside eval, as
  `Exception::Refused(N)` with a code (#2544).
- A refused request changes neither eval's state nor the binding's.
