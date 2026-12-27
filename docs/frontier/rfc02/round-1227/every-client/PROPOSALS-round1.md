# Work worth filing

## Stop removing the same method on every redefinition

Consider three ordinary definitions of the same signature.

```julia
f(x) = 1
f(x) = 2
f(x) = 3
```

The third definition needs to retire the second. In
`definition/src/Define.antt:169–180`, `replaced` handles a removal by
dropping its target from the **later** entries. The target is earlier.
[Replacement.again](./all/Replacement.antt) isolates the error for
any two method bodies with the same signature and any starting index.
The result includes both additions. Lines 269–274 append the extra
removal. `Choice.antt:1136–1143,1171–1176` tests membership, so this
does not by itself show a wrong winner. Extra events cost space and
advance worlds.

First collect removed indices over the visible prefix, as choice does.
Skip those additions before checking signature equality. Include a
private table and different signatures in the tests. Close when each
replacement retires exactly the visible matches, a run of repeated
replacements grows linearly, and old ages still select the old body.
Review any changes to observable world numbers separately.

## Cover branches inside Base when exporting a library

A successful lookup of `string(::Int64)` does not certify its callees.
The two positive, two-digit prints in `calls.jl` miss a remainder call
on the single-digit path. The earlier small export can even select a
fallback successfully when it lacks the winner. The current fix here
adds probes by hand.
Run `nice -n 19 bash docs/frontier/rfc02/round-1227/every-client/all/check.sh --narrow` to see the
uncaught exception from `string(0)` with the original probes.

For each image, list the method queries reached, including the
function, lookup types, age, winner and static arguments. Check successes
against a wider table too. Record the first uncovered call before later
exception handling masks it. Exercise both `string(0)` and the old
`pick` fallback. Close when an export either supplies checked answers for
the whole declared input class or stops at the first unsupported query.
A probe list alone cannot establish that universal property.

## Let the integer printer run again on a used heap

[Every.println](./all/Every.antt) covers every word from the
initial heap. [Lines](./all/Lines.antt) handles one sequence
by carrying its heap explicitly. Reusing the first lemma would discard
prior allocations.

First isolate the part of the state read by the digit table and output
stream. Prove a print segment stable under unreachable earlier allocations
and a shifted fresh-object counter. Use that lemma to build the next
certificate by induction on the words. Close when `Both.all` works with
an arbitrary list and needs no supplied certificate. If object identity,
published addresses or mutations of the output stream become visible,
state and preserve their relation before attempting that induction.

## Translate a second method of the same function

[The earlier translator] accepts a fresh generic and one body at
index zero. It refuses an existing binding. The evaluator appends bodies
and indexes into the combined list. The two layouts need an explicit
mapping even when the method name is fresh.
[Worlds](./all/Worlds.antt) checks the old and refreshed lookups
for new Boolean methods. It supplies the definition events directly.
Execution still needs to produce those events and install the right bodies.

Start with a generic fallback. Call it, add an Int64 overload and repeat
the call. Reuse the generic's identity. Record the evaluator's body offset
and the definition's addition event. Keep old and refreshed callers
separate. Close when both ages select their own expected bodies, replacing
an equal signature works, and a crossed pair of binary signatures either
produces related errors or is refused explicitly.
