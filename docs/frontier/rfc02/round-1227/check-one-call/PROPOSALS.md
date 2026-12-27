# Issues worth filing, best first

Reproduce with `bash docs/frontier/rfc02/round-1227/check-one-call/round3/run.sh` from the repository root.
The first example is outside the frozen draw.

## Preserve bound variable identity when exporting equal Julia types

**Ran.** In `docs/frontier/rfc02/round-1227/check-one-call/round3/identity.jl`, two declarations of
`Tuple{T,T} where T` have distinct variables. On rc1 and rc2, testing
`(p ? A : B).var === A.var` always returns true under normal compilation.
Swapping the arms and negating the input always returns false. Both
follow the input with minimal compilation. Each passes a single
carefully chosen witness.

**Proved.** `round3/src/Identity.antt` confirms the first optimization
on the image and detects the second conflict. **Read.** The exporter
uses a shared type key before descending to the binder
(`definition/tools/export.jl` lines 185–200). The image can therefore
hide the same distinction as the optimizer.

**Guess.** Give observable binders stable identities while preserving
Julia's equality of their enclosing types. Start by checking both
orders and a true alias `const C = A`. Stop and revise the representation
if it splits the alias, changes type equality or loses the variable
identity. Until then decline replacements depending on such reads.

The remaining paths are under `docs/frontier/rfc02/round-1227/check-one-call/round2`.

## Let the checker skip a library call inside an unfinished proof

**Proved.** `src/Caller.antt` returns to an unknown caller after
25 moves for the first byte of many strings. The skipped path originally
took 707 or 728 moves. The two runs meet in the same state. The proof
needs only a header and a byte. A complex parser can use this result
even if checking the whole parser takes too long.

**Guess.** We lack a way to discover and apply such results automatically.
First teach the evaluator to recognize this one method at the proved
world, discharge the two heap reads and resume from the checked
return. Try it during parsing and padding. Count the cost of looking up
and testing the guard, including misses. Stop if checking the conditions
costs as much as replay or the state fails to match at any return.
Try a second method only if the first pays on calls from other files.

## Check the translation of Julia's optimized branches

**Read.** `guards.jl` lines 39–55 change block numbers into statement
numbers and resolve a concrete invocation again. The proof still trusts
that translation. **Ran.** Even a second execution engine can be
unavailable. In `boundary.jl`, reading the first byte of "julia" in
a compiled closure gives 106. Interpreting its optimized body stops at
the inlined C call on rc1 and rc2. Keeping the pointer lookup as a Julia
call gives 106 both ways.

**Guess.** First export the original blocks, successors, argument slots,
callee identity and world alongside one guard. Have AnTT check each
mapped instruction and both targets of every branch. End this route if
the records omit something needed to identify the invoked method, or
a mapped body disagrees with its compiled closure. In either case,
refuse that instruction until the missing information is represented.

## Make a budget stop point to the expensive operation

**Ran.** Three calls exhausted 30,000 tracer steps. Two had entered the
selected method. One had not. `paths.jl` lines 7–16 retain that distinction.
The stop still gives no breakdown of where those moves went.

**Guess.** Record visits per backward edge, the last few method and
statement numbers and the first external operation. Start with the
edition parser, complex parser and next product in this lot. Keep it
only if a second reader can locate the expensive loop or boundary from
the record and a larger bounded run confirms it.
