# Issues worth filing, in order

## 1. Reject an image when two different Julia variables have become one

The round-three run caught this on five examples whose answers were
correct. Try D0988, `startswith("Julia")("JuliaLang")`. In rc1 the
comparison `Base.Fix2.var === Base.Fix.body.var` is false. The archived
bindings use the same variable for both. D0965, `textwidth("March")`,
has the analogous problem with Fix1. An output-only gate misses it.

Start with the binder patch and five checks in `docs/frontier/rfc02/round-1227/check-an-image/round3` as
a follow-up to #3172. Walk the live variables in both directions,
including those under unions. Retain the genuine-alias control in
`repairs/binders/binders.jl`. Require the checker to distinguish the
old images from new ones even with output hidden. Stop if any live
alias splits or independent variables merge. Keep the separate issue
about compiled code choosing the other branch.

## 2. Add a library method once and check new dispatches separately

A library trained on odd ranks supplied 8,667 of 9,067 choice rows in
the other half, yet 42 programs needed more. Five needed new questions
without a new entered library method. The current certificate lives in
one rc1 process. An image or a new Julia process cannot carry over its
object identities.

Start with D0892 and D0263. Match the same `unsafe_write` at events
202 and 152. Give declarations, binders, methods, slots and operands a
checked correspondence across fresh processes. Keep a pinned Julia
lookup for every new dispatch tuple. Measure bytes read, reading time
and whole-program acceptance on a second disjoint set. Abandon a
persistent format if it saves no end-to-end time, or if a changed
method can reuse its predecessor's answer.

## 3. Make a compiler query explicit when replay depends on it

D0493 prints `"hi"` and needs two answers about iteration. D0779 and
D0849 each need one. The current image substitutes a table reader
for `Compiler.return_type`. Its fallback is `Any`. A missing answer
can look like a real answer. The new reader independently recomputes
all four, but it still needs to know about the substitute method.

Start with a host request naming the function, argument types and
world. Record the reply separately. Try the four requests and a
genuine `Any` reply. Finish when replay can distinguish a missing
reply from `Any` and refuses any fifth request. Drop the design if
the reply also depends on unrecorded compiler state.

## 4. Name the buffering policy in a test's expected output

Run `nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round3/repairs/streams/run.sh`.
In `order.jl` one thread writes left, triggers an import warning and
writes right. A pipe sees that order. A regular file gets the warning
first. The runtime warning bypasses the Julia stream's buffer. The
same source and process settings can give different stderr bytes.

Add these two host choices to the yardstick as separate tests. Save
the stream types and redirection mode with the transcript. Require
each mode to reproduce its own order, including a control with an
explicit flush. If the order varies even within a mode, limit that
test to a partial order and report the reason.

## 5. Print several checked normal forms in one cold invocation

After the main run, pass its printed project directory to
`nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round3/batch.sh DIR`. On the first four
examples, asking AnTT for one list took 6.76 seconds. The four
separate requests took 20.45 seconds in total. Peak memory rose
from 220 to 306 MiB. With the same constructor names in scope, the
four terms matched byte for byte after adding just the list syntax.
This is one small timing trial. A list also shares one failure
boundary across all entries.

Start with four independent output records per invocation, each
identified by module and declaration. Recheck common dependencies
once. Measure total CPU time and peak memory across size groups,
including cases where one print exceeds its limit. Keep single calls
if savings disappear, resource limits become unpredictable or a
failure can be mistaken for another entry's answer.
