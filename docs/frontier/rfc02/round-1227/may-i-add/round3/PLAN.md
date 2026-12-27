# Before inspecting additions

The supplied reports already describe some showerror additions. No
release diff or inventory for this experiment has been opened. Do not
pick by function name or observed effect.

## Inventory

Use adjacent pairs of the four requested snapshots in order. Load Dates,
LinearAlgebra, Markdown, Printf, Random, REPL, Serialization, SparseArrays
and Test. They cover formatting, protocols, numerics and tools. Inspect
functions exported by Base or those packages. Include additions by those
nine packages or their submodules, to generics already seen in the older
snapshot. Exclude constructors. Compare printed positional signatures
under a consistent module context. Report limits of this proxy and check
the individual examples in the source. I expect at least ten additions
with ordinary slots in total. If there are none, this fragment misses
the requested test.

Draw all added signatures with one through four ordinary, nonparametric
nominal slots, including Any. If there are over forty on a transition,
take the first forty by sorted function and signature. Also take the
first three remaining, more complex additions on each transition as
controls. Keep refusals. Do not replace them with easier cases.

## Predictions before the dispatch comparison

Ask what happens if just this signature is added last to the later
library with that row withheld. Keep the later types. Never attribute
all changes between versions to that one edit.

Compare the test for preserving all successful selections with preserving
all downstream winners that require an argument of a concrete type the
client owns. Assume ordinary single inheritance and fixed arity. Record
what happens to a direct call and to the truth of applicability. I expect
at least one unconditional failure to be safe for owned winners, one
genuine client ambiguity, and one unsupported case. If every owned result
is vacuous or unknown, that question is of little use. A counterexample
to an accepted guard kills the claim. A predicted witness that cannot
actually win before and fail afterward kills the explanation.

Before trusting it, try an independent enumeration, cold and previously
called Julia tables and an attack by a reader unfamiliar with the reasons.
The negative control is a real caller that changes behaviour on gaining a
method despite losing no previously successful selection. A tool that
calls that safe for the caller fails even if the dispatch claims hold.

## Before probing command interpolation

Two independent leads cross. The draw contains two iterate methods on
Markdown.MD. A reader who had not seen that draw pointed to command
interpolation as a listener for hasmethod(iterate, ...). The caller in
base/cmd.jl consults base/essentials.jl. Try the input at rc2
Markdown/test/runtests.jl line 668 and the empty document. Construct
Cmd objects only. Run no command from them.

Start with 1.13.5. Add just the second, continuation method from
rc2 in memory. I expect no change. Add the one-argument entry method.
I expect one interpolated argument to turn into three, or zero if empty.
Use the unmodified releases as controls. In a separate process try
the other order. Entry alone should make the nonempty case fail on the
first continuation. If the public expression doesn't change in the
controlled comparison or the previously selected outer method changes,
the claimed explanation fails. If the isolated pair disagrees with the
release, don't claim that it accounts for more than the branch.

## Before prospective runs and cross-checks

On 1.13.5, pass real iterate and each proposed MD signature to the
checker before installing it. I expect the unary signature to pass
ownership but fail the command's registered applicability question.
For the binary addition, let a client store its remaining items in
a cursor, defining iterate(anything, cursor). Expect the client winner
to become ambiguous, even if the caller worked earlier. Any disagreement
between a fresh call, a warmed call or the installed rc2 library and
the prediction refutes that replay. Also test a more precise client
whose first slot already names MD. It should retain its dispatch.

Run the nominal criterion against a separate exhaustive search with
two arguments, two fresh leaves and three library names. A single
disagreement kills the implementation. Refuse a DataType slot rather
than classify a type-object call by typeof. Check the earlier source
and names for all plain rows. Count signature changes as well as
overloads, without claiming a whole-release cause.

## Before comparing the ends of the same upgrade

Eighteen of the 37 plain additions have all type names available in the
earlier snapshot. On each, try adding the row FIRST there. Compare with
adding it LAST on the later snapshot, as above. Keep refusals. I expect
the two Markdown verdicts to agree. I expect at least one change of
evidence because of sibling edits. A conflicting verdict rules out using
one order as a proxy for a whole upgrade. A failure to resolve a name
forbids claiming an old call. Check one control suspected from reading
the two LinearAlgebra/src/matmul.jl files at line 59. I predict the new
printed signature describes an existing domain. If Julia considers
their tuple types unequal, drop that explanation.

## Before testing the meaning of a warning

The two orders disagree on the old answer for unix2datetime. Register
an integer applicability query. I expect a warning only when adding
last, even though both real releases answer true. If either real release
answers false, that warning may mean an actual release change.

Seed one MersenneTwister with another. Based on Random/src/RNGs.jl
in 1.12.6 and MersenneTwister.jl in 1.13.5, I expect the earlier
dispatch to succeed and its body to throw MethodError. The later one
should return the receiver. A previously working call would refute this
example of a useful change that the broadest policy rejects.

## Before testing a stronger equivalence

Prediction. The owned-winner criterion also says exactly when every
successful call still has a winner, even for unrestricted clients.
A previous winner crossed by the addition must be narrower somewhere,
leaving a slot for a new owned witness. A newly winning addition can
only have displaced a broader row when the criterion passes.

Try the same 2,304 cases but search all concrete calls and unrestricted
single client signatures as well as the empty client. Decide by
selecting the unique best match twice. Kill the equivalence if a
previous winner can be lost to ambiguity after a pass, or if a reported
loss of an owned winner only changes the method and leaves the call
working. Require an AnTT proof for arbitrary client tables.

## Before testing migration advice

Expect explicit string conversion to keep one argument for both
documents across both actual releases and both orders. Reject this
advice if it ever gives another argument count or different text.

## Final replay

Expect the same 46 rows, both installed controls and the prospective
outcomes, agreement in both finite searches, and all eleven AnTT
declarations checked with no holes and no cache reads. Treat any
discrepancy as a failure until explained.
