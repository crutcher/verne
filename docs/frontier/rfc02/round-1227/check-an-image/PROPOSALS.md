# Issues to file, best first

## 1. Keep dispatch tickets attached to the code that gives their numbers meaning

Run `nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round2/run.sh`. Compare C136 and C137.
The complete lists of 79 numeric tickets are byte-for-byte equal.
In one list a type number denotes immutable P. In the other it denotes
mutable M. Today's reader regenerates tickets separately. A shared cache
indexed by those lists would lose the difference.

**First step.** Check a ticket bundle against the actual image, program,
entry, Julia version and initial definitions as a unit. Make reuse across
images require an explicit correspondence of types, bindings and methods.
Start with these two programs and a second run of each.

**Exit test.** Repeats can reuse evidence. The mutable and immutable
declarations stay distinct even if all dispatch numbers match. Drop
cross-image reuse if the correspondence costs more than rereading.

## 2. Check the cost of defining a type once for a batch of scripts

In the five scripts, 395 of 403 dispatch tickets are first used before
statement two. The wrapper, Base's constructor builder and the prelude
all contribute. We have no measurement of how much of that work a shared
checked library could save.

**First step.** Record time and bytes for reading each distinct method's
lowered code separately from looking up each tuple. Share the checked
code for unchanged Base methods. Keep the environment check from issue 1
and ask about dispatch in each world. Include C050's two installations,
even though it calls neither constructor.

**Exit test.** Repeat on the next silent scripts, recording total wall
time, memory and bytes. Keep the simpler reader if sharing saves little.
Reject any cache that loses the switch from no method to the new winner.

## 3. Preserve the first call when a program changes its own data

Run `nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/run.sh`. In `docs/frontier/rfc02/round-1227/check-an-image/cases/state.jl`
the first call changes Left(0) to Right(0) and returns true. Export
and replay agree on false. Earlier snapshots also merge the two types.
In `cases/edge.jl` they confuse a reference with integer 2. The new
world checks cover no such starting state.

**First step.** Let discovery nominate roots. Reload before any call.
Compare typed graphs with distinct representations for bits, records,
unassigned fields and edges. Map shared references in both directions.
Keep the first disagreement.

**Exit test.** Recover both original starts and the first answers or refuse
the export. Exercise a cycle, a shared cell, two equal unshared cells
and a pure control. Drop any encoding that still merges the examples.

## 4. Attribute warnings to the call that emitted them

In `docs/frontier/rfc02/round-1227/check-an-image/cases/warn.jl` a C warning reaches outer stderr while
the result row is empty. Multiple calls can share that stream.

**First step.** Capture descriptors 1 and 2 until exit for one process
per call. Separate the result channel and reject noisy setup.

**Exit test.** Each warning arrives once. Silent neighbours stay empty.
Reject attribution if a delayed write can land in another row.
