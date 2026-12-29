# Who says a limit was reached?

A foreign call can signal either of the evaluator's resource limits.
Both engines then agree on the wrong cause. This directory checks a small
counterexample against Verne's exported AnTT definitions. It also proposes a
condition for a host that wants to rely on those signals.

## Check the example

From the repository root, with Verne's Rattle toolchain, run

```sh
nice -n 19 env BAZEL_NO_SLICE=1 bazel --batch build --jobs=1 --symlink_prefix=/ --lockfile_mode=off --repository_disable_download //docs/frontier/foreign-reply:check
git apply --check docs/frontier/foreign-reply/Foreign.patch
```

The build selects this library's own theorem. Rattle checks the modules
listed in [specs/Lib.antt](specs/Lib.antt) against the contracts of its
dependencies. The library has no executable code. The larger target
`:reply_laws` also builds dependencies' proofs and test proofs. The patch
is for discussion. The build uses the original evaluator. To compare the
proposed insertion with its checked copy, run

```sh
cd docs/frontier/foreign-reply
sed -n '/^+[^+]/s/^+//p; /^+$/s/^+//p' Foreign.patch | sed '$d' | diff -u - <(tail -n +7 specs/Law.antt)
```

## A run that asks for more forever

[Witness](specs/Witness.antt) binds every name. It refuses computed pointers,
counts allocations and acknowledges every event. These choices satisfy the
pointer, unbound, refusal, allocation, write range and two event laws. Its
single parameter is the exception it sends for any name. Replace that
parameter with a numbered refusal and the same laws still hold.

The code reads foreign global `x` and returns statement one's value. The
machine pauses at the request with no caller and at least one unit left.
Service spends no fuel. Only pushing a method frame would test call depth.
The binding can therefore report either limit where neither test failed.

Both `eval_ir_under` and `s_eval_ir_under` leave the raw exception in
`finished`. Both `_in_under` roots apply `out_of_calls`, even with no methods.
That converts `exhausted` to `out_of_fuel`. All leave `stack_overflow` as
a finished throw. `finished` alone cannot certify a Julia answer.
The machine equalities use the existing agreement theorems. Those theorems
quantify over arbitrary bindings and say exactly what we need here.

## Scope of the proposed law

[NoLimits](specs/Law.antt) reserves two tags on calls. Allocation already
excludes every throw. [Boundary.exact](specs/Boundary.antt) equates the
Boolean test on a reply to absence of either limit immediately after
`Foreign.taken`, for every codec, buffer list and heap. This makes it the
weakest pointwise restriction for that boundary. Allow either tag and the
witness applies. Restricting only reachable states or requests would be a
different statement. Later code can of course use up its budget.

A theorem about the cause of a limit should require this law. Agreement
should stay unconditional. Adopting the patch adds a predicate. Enforcing
it also needs a proof from each host, for example a ghost field on a more
restrictive interface or an invariant on reachable host states.

No tag test establishes the truth of a returned value, a Julia throw or a
refusal. [Boundary.JuliaThrows](specs/Boundary.antt) gives a separate option
for ADR 0010. It requires every `threw` to carry a catchable kind. That also
rules out smuggling a bare, numbered or named refusal through `threw`.
A real foreign refusal still uses `refused`. Requiring calls to receive
only call replies would separately rule out R4815.

[Bindings](specs/Bindings.antt) covers the entire lookup table, including
failed signatures, and both evaluator test bindings. [Files](specs/Files.antt)
covers the two CLI wrappers. A safe file slot is empty or contains a
limit-free reply. Calls preserve this invariant and allocations keep the slot.
Both unrestricted wrappers admit counterexamples. An actual binary host
fills the slot from a file read. Verifying that the host read the right file
is outside this model.

## Following a reply through Verne

Paths here are under `crates/verne/`. The request and reply constructors
are in `eval/specs/Foreign.antt:52–92`. The two services are in
`eval/specs/EvalIr.antt:1284–1331`.

* On a call, including a global, `taken` passes through any exception.
  A foreign refusal gives `foreign_unbound` with the request's global
  flag and name, empty for a pointer. The reason disappears. A binding
  can instead throw `foreign_unbound` with invented fields. It can even
  change its state on that reply. `RefusalKeeps` mentions only `refused r`.
* A value with writes can fail a range check (R4814) or a decode (R4813).
  For example, writing 2 into a one-byte Boolean field fits but cannot
  decode. See `Foreign.antt:294–310,387–412` and
  `eval/src/foreign_tests.rt:214–240`. The trait requires four laws
  (`eval/src/foreign.rt:121–142`). `WritesNamed` is an additional
  condition. Globals carry no buffers, so under that condition their
  returned values have no writes.
* `AllocAnswers` allows any handle. The evaluator checks that it equals
  the heap length and otherwise refuses with R4831. Out of memory gives
  R4832 today, despite the Julia exception described at `Foreign.antt:75–76`.
  At a heap length of at least 2^32 the evaluator stops before asking.
  Conversely, neither law nor type prevents an allocation reply on a
  bound call, despite the comment at `Foreign.antt:226–227`.
* The separate event channel carries only success or a failed write
  with a prefix and code (`eval/specs/Binding.antt:16–43`). A failed write
  can override the action with a catchable `IOError` (`EvalIr.antt:1370–1389`).
  There is no arbitrary exception field.

### What the program can observe

[Handlers.escapes](specs/Handlers.antt) lifts the one-frame
`eval/lemmas/Laws.antt:41–86` result through the entire caller stack.
`Unsupported` includes all three refusal forms. Together with `Exhausted`
and `StackOverflowError` these are exactly the kinds that no handler takes
(`base/specs/Lib.antt:367–396`). A value never enters exception handling.
An ordinary throw enters the nearest open handler unless it is stale
(R1565). Reading the caught object can itself fail (R1563,
`EvalIr.antt:1882–1890`). A `finally` uses a handler for its exceptional
path (`lower/specs/Lower.antt:834–860`). A limit cannot reach that copy.

At zero fuel the driver stops directly. The recursive caller translates
callee exhaustion to the uncatchable signal. Call depth is tested on
entry to a method (`EvalIr.antt:400–405,2064–2078,2092–2094,2256–2263,
2286–2289`). Increasing depth can change a raw `finished` limit into a
value. The factorial test expects this at two and three frames
(`eval/src/eval_ir_tests.rt:652–685`). A limit is outside RFC 12's
premise of a Julia outcome (see the local copy at
`ea12f9859:docs/frontier/rfcs/12-limits-and-profiles.md:82–101`).
RFC 01's catch-all example is a warning in
a draft (`docs/frontier/rfcs/01-honest-outcomes.md:36,86–101` from the
repository root). Current Verne filters by kind.

The fuel theorem in `eval/lemmas/Walk.antt:143–159` concerns the
bodyless, refusing evaluator. The older tree proof in
`lower/proofs/EvalFuel.antt:19–30,261` excludes its nesting failure.
Neither implies a retry will succeed. Repeating a run can repeat its
already delivered effects. A host must also hold the environment fixed
when comparing budgets. A host that seeds a binding with the profile
can return that information as an ordinary value. Neither restriction
on throws prevents such a leak.

### What the host can observe

Lowering chooses the raw root with no body table and the converting
one with a table, even an empty one (`lower/specs/RunWith.antt:71–75,
216–219`, `lower/specs/Run.antt:534–539`). A raw throw becomes an
uncaught event. Converted exhaustion becomes `ran_out`
(`lower/specs/Run.antt:146–155`). The former gets file context and
the latter a plain fuel message. The exit status for either is 1
(`cli/specs/Lib.antt:551–555,847–866`, `cli/specs/Session.antt:101–109`).
The session's own file request uses `outcome_of` directly. A throw on
an include is reported as thrown, a failed package read becomes R4101
and a returned non-string becomes R100 (`Session.antt:257–274`).
These consequences describe a custom host. The binary does not supply
the witness.

### A callback exception is a different event

In Julia 1.14.0-rc2, `base/boot.jl:489–491` defines a constructible,
fieldless `StackOverflowError`. The Unix signal path throws the runtime
object on a recognized stack fault (`src/jltypes.c:4597`,
`src/signals-unix.c:615–620`). The test at `test/stack_overflow.jl:22–35`
catches a recursive overflow. A caller using `jl_call0` gets a null
result on a throw and can retrieve the saved exception with
`jl_exception_occurred` (`src/jlapi.c:211–214,343–361`). Direct callback
tests exist (`test/ccall.jl:933–942`), but the manual warns against
throwing across C (`doc/src/manual/calling-c-and-fortran-code.md:174–176`).

A single untagged source for both events would make them indistinguishable.
Use `thrown_value v` once the adapter can supply the Julia object, or
give it a distinct catchable constructor. `Boundary` checks eligibility
for every such value. It supplies neither a callback implementation nor
a representation of this particular Julia type. The six reference entries
do not call back.
