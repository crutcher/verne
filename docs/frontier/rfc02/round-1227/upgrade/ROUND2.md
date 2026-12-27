# Two callers, one world, two answers

**Ran.** Two Julia 1.14.0-rc2 callers with identical bodies evaluated
`f(3)` in one process at world 44622. **Left got 1. Right got
MethodError.** Both answers repeated. Swap which caller ran earlier and the
answers swap. A rule given only the method declarations, world and
argument types cannot explain both.

**Ran** from the root with `nice -n 19 taskset -c 0 docs/frontier/rfc02/round-1227/upgrade/round2.sh`.
[Replay and limits](./README.md). Sixteen fresh processes, one
thread each. AnTT checks the proof without cache reads.

## What would kill it

**Guess before running.** [Drop the witness](./FALSIFY.md) if
matching the definitions, order, arguments and world erases the split,
or only reflection differs. A helper who had not seen the reasoning
suggested varying a lookup on an unrelated function. That attempt
to kill the result produced the split *within one process*.

**Read.** Installed Julia `share/julia/test/ambiguous.jl` 1140–1164
and 1172–1187 expect MethodError in both orders. Call the three
methods A, B, C in the first order. A beats B, B beats C, C beats A.
Their trailing arguments take the first integer’s type, `String`, or
`Union{Int,String}`, respectively. Zero trailing arguments fit all three.
Lines 1588–1595 add an Int method to another function,
`NoLosersBit.f`, here called q.

**Ran.** [The probe](./look.jl) reads those declarations unchanged.
Look up q on Int or Int8. Between the second and third definitions of f,
optionally ask `which(f, (Int,))`. After the third, call f directly and
through either Left or Right. Add q's Int method. Call both
and repeat. The rows below use the first order. E means MethodError.

| Earlier action on f | q lookup | Earlier caller | Direct before q edit | Left after | Right after |
|---|---|---|---|---|---|
| None | Int | Left | E | E | E |
| which on Int8 | Int | Left | E | E | E |
| which on Int | Int8 | Left | 1 | 1 | 1 |
| which on Int | Int | Left | 1 | 1 | E |
| which on Int | Int | Right | 1 | E | 1 |

**Ran.** The second order A, C, B with `f(1)` gives the same pattern
with 3 replacing 1. An earlier ordinary call works too. Even
`maybe(false, f, x)`, whose body is `take ? f(x) : nothing`, suffices.
The probe checks all three matching definitions, all six comparisons,
the world inside each successful caller, and function, arguments and
world on each error. Even the measurement mattered. Binding
a fresh global to save a result advanced the world by one.

## An exact test for keeping a successful call

**Proved.** [Refresh.refresh](./src/Refresh.antt#L173) gives an
exact test for **every previous success** of the real definition's
`choose`. Fix the call types. Keep the hierarchy and old event prefix.
Append any batch without removals.

**The same method and static parameters survive exactly when
`choose` can decide each new fit it considers and the
old winner beats every new match.** Earlier losers still fail on the
old prefix. No transitivity is needed. A loser beating a newcomer
is insufficient.

**Proved.** [Cycle](./src/Cycle.antt#L25) checks the hand-translated
signatures. The second match in A, B, C preserves A and its type
parameter. The third defeats reuse in both orders. Full choice gives
ambiguity, also with q's two methods. This proves dispatch in the
definition. Translation and the runtime mechanism remain open.

**Read.** [Store.reuse](../../choosing/src/Store.antt#L157)
asks that no new method could match. [Cache.refresh](../../redefine/src/Cache.antt#L29)
takes its shortcut only for one addition to another function.

**Guess.** Both shortcuts are too timid for successful calls. Make
every engine justify reuse with the same test. Save the winning
signature, event count and removals. Fit only the new rows. Recompute
on failure or doubt. Require an upgrade test that swaps the callers
as well. A cold run agreed with the definition here. A warm run
alone could have certified that the broken call still worked.
