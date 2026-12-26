# A loop for two terms

[run](src/lib.rt) takes move code, view code, a mutable image of the current
state and a log. It returns the number of completed moves. If the final view
succeeded, it also returns a reason and that entire view. [The example
driver](demo) reads both programs, the image and the schedule from a file.

From the repository root run

```sh
P=docs/frontier/rfc02/one-evaluator/prefix
bazel build //$P //$P/bridge //$P/demo
bazel test //$P:prefix_test
```

## The contract

The Rattle contract gives equality with [drive](model/src/Loop.antt) on
every input. Each call of either program gets fresh fuel. The move budget
counts only commits. View runs before a move and at the budget, even if the
budget is zero. An ending at the budget counts as an ending.

[report](bridge/src/Closed.antt) relates a result with a view to the
[shared Report](../../stackless/basis/src/Prefix.antt). Given an output
image `z`, count `n`, reason `r` and observation `w`, it concludes

```antt
(t : State) × S t z × Report s l b t (n, r) × O (view t) w
```

Here `s` is the starting state, `l` the log and `b` the budget. A caller supplies

* relations `S`, `I`, `O` for states, inputs and sights, together with a
  related starting image, schedule and quiet default
* two closed terms `m` and `f` with meanings equal to `move ours` and `view`
* a proof that an encoded sight has a zero tag exactly when it has ended
* the contract equality for a call with the code of `stepTerm m` and
  `viewTerm f`.

The bridge turns the curried terms into code on the loop's inputs. Each
log entry is `pair (num thread) input`. Missing entries use the supplied
encoding of `(0, quiet)`. A move receives the pair of that entry and the
state. View receives the state. Its result convention is a pair with a
numeric tag and the payload, with zero for ended and one for waits.
The loop follows the log even for a thread waiting for an answer.

[Correct.sound](model/src/Correct.antt) also covers lost observations.
A move that returns no value leaves the state and log position untouched.
The result carries `uncovered` and the preceding view. A view that returns
no value leaves an exact prefix and a failed view call. In that case the
caller receives the count and no observation. These refusals can result
from lack of fuel, an invalid operation or an arithmetic limit.

For every call of the driver, [Explain.explain](model/src/Explain.antt)
identifies the final call of view on the returned state. An `uncovered`
answer with a view also gives the exact failed move call at the returned
log position. This identifies which call failed. The machine has one
refusal for fuel exhaustion, inadequate arithmetic range and invalid input.

The theorem starts after loading. It does not supply the two closed terms,
select the right programs in a file or validate their value encodings.
It makes no termination claim for a Julia program. A sight describes an
ending or pending requests. A host must still handle requests and collect
any printed bytes. The evaluator's [resource limits](../README.md) apply.

## Views before completed moves

`prefix::record` takes the arguments of `prefix::run` and a final
`&mut Vec<Rc<V>>`. It appends the view from immediately before each
completed move. The returned state, count, reason and final observation
follow the same contract as `run`. If a move fails, its observation stays
in the answer. If the final observation fails, all previous views remain
in the vector. Only recording retains these extra values.

Start with an empty vector to use
[history](bridge/src/Closed.antt). Its two equations are the two clauses
of `record`. It gives the ordinary `Correct` result and the relation
`Views O s l n ws` for the entire vector. In
[Receipts](model/src/Receipts.antt), `count` says its length is the
number of completed moves. For any index `i < n`, `before` relates
entry `i` to `view (run ours (prefix l i) s)`.

A client can extract just the request acknowledged by the scheduled
input and the datum supplied in reply. For any such reader that agrees
with `heard_at` on related values, `conversation` shows that reading the
views in order gives exactly `talk ours (prefix l n) s`. This equality
covers the completed prefix. The client supplies the reader and its
agreement proof.

## If the final view is missing

For the specific representation generated for Julia, call
`prefix::interrupted` on the returned state when the answer is absent.
It looks at just the option tag of the seventh field. The proof
[missing](../gen/Talk.antt) identifies this with the flag of
`State.over`. It supplies a reason and the same Report for this case,
including at zero fuel. An ending may exist that cannot be displayed.
Use the [recording driver](../observe) to see this distinction.
