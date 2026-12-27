# What the quantifiers buy

## One use of one promise

Fix a caller body, a domain of initial states and a forbidden observation.
The domain includes arguments, heap, globals, task state and any other
context that the observation depends on. It must cover future inputs too.
It can instead be a restricted domain with a check at use. An assertion
about a selected method's body covers a generic call only after one also
checks entry dispatch. Include entry lookup as a step for a claim about
the generic function itself.

For example, an exception caught inside the caller need never reach a bad
state for “never throws”. A failed lookup may enter that same handler.
For “no effect”, make the first externally visible action bad, including
one followed by an exception or infinite loop. A counter increment followed
by a decrement can be visible in between. Allocation and mutation of
private scratch storage need separate reasoning about who can observe them.
Treat undefined behavior and unsupported operations as reasons to decline
the optimization. This model supplies no theory of aliasing, concurrency,
resource errors or external code.

## Rule for a change

In [Policy](src/Policy.antt), use one graph for all the tables being compared.
A state might contain the whole call stack. Every step is either fixed or
labelled with a question and an answer. The only table dependence is which
labels are enabled. In particular a fixed step cannot secretly consult the
current method table. With a world switch one would have to model that switch
and the destination's answers. Start with ordinary fixed-age calls.

Write `W(q)` for all replies possible at question `q` in this world.
It is a set, so it can also describe a conservative approximation.
There are two useful choices of granularity.

1. A question names a function and argument types. The reply names the
   selected code and static parameters, or a lookup error. Steps enter
   actual bodies as data. Nested lookups use the same rules. Identifiers
   must bind the same code across the compared tables.
2. A question names a call in a particular input domain. The reply summarizes
   behavior. Cover all possible outcomes, relevant post-states and observable
   prefixes, including effects before divergence. This needs independent
   evidence, tied to dependencies of the summary. For the device pair,
   the only hooks considered return literal Booleans. A body containing
   another call would need more evidence.

Neither admits encoding a missing method, ambiguity or unknown result by
the empty set. An incomplete transition graph can make safety vacuous.
Resolve errors, model all possibilities or refuse the shortcut. For the
definition's treatment of ordinary calls see [Rows, lines 23–33](../../definition/src/Rows.antt#L23)
and [Calls, lines 250–267](../../definition/src/Calls.antt#L250).

For a candidate invariant `I`, the table-independent obligations are
`Entry ⊆ I`, closure under fixed steps and exclusion of bad states.
The remaining condition is

```
Allow(I,q,a)  =  for every edge s --(q,a)--> t,  s in I implies t in I
Fits(W,I)     =  for every q and a in W(q),  Allow(I,q,a)
Promise       =  for every W,  Fits(W,I) implies Safe(W)
```

For the move from W to V, every answer in V must come with its old
membership or satisfy Allow. In particular this is a check of the
**result of resolution in V**. A method addition may remove an old
answer and enable an ambiguity. An unchanged outer winner may call a
different helper. Recheck every question that can change, including in
previously dormant branches of the invariant. A proof using summaries
must also recheck or invalidate affected summaries transitively.

For a fixed invariant this is the weakest restriction on enabled labels
that keeps it closed. An edge leaving I witnesses failure of closure.
Its source may be unreachable in a particular table, so another proof may
still work. In [Cut](src/Cut.antt) `Covers` requires a list containing every
possible dispatch edge. `cut` keeps the labels of edges leaving I.
`passes` tests that none is enabled. `checked` takes separate evidence for
coverage, the local obligations and an upper bound on enabled answers.
Overestimates may refuse good cases. The check does not discover an
invariant or establish completeness of a front end.

## Why keep more than one proof?

For any fixed graph, `mixing` characterizes a single invariant independent
of table identity. The union of the tables' answers at each question permits
choosing a different table even on repeated occurrences of the same question.
The reverse direction uses reachability under that union. This need not be
decidable or yield a small invariant. Adding a fixed table tag to the state
and testing it in every edge changes the graph. It can encode a family of
proofs with different branches.

For the devices the graph asks first about the left device. If it answers
true, ask about the right one. Two true replies lead to conflict and then
an escaping exception. `keep p` in [Hooks](src/Hooks.antt) requires
proposition `p` at the second question. Taking it to be impossible excludes
that state. Taking it to be always true includes it. The corresponding
forbidden lists from [Guards](src/Guards.antt) are singletons.

| Left | Right | Proof excluding the second call | Proof allowing the second call | Caller |
|---|---|---|---|---|
| false | false | fits | fits | returns |
| true | false | fails | fits | returns |
| false | true | fits | fails | returns |
| true | true | fails | fails | throws |

The two individually safe extensions together enable the bad path. The
impossibility statement excludes a single conjunction of independent tests.
A rule that consults the current table before approving an addition may
accept whichever extension comes first and reject the second. A compiler
can keep both extensions and give up only the optimization.

## Where to draw the boundary

Ask what the API author means to observe. If an extension's choice of value
is part of the API, dispatch and pass the required behavior on as a condition.
If a fact is about representation regardless of the public view, the source
should use primitives for representation. This is a design choice for the
library. An evaluator of existing source must honor its actual dispatch.
Even after a source change, verify every remaining call and field precondition.

For a mandatory public guarantee, require a proof that covers every
admissible extension or enforce the contract at admission. A failed guard
cannot justify publishing the same guarantee. For an optional optimization,
use the guarded proof only for the stated domain and world. If it fails,
fall back before relying on it, including in compiled callers. Never run a
callback speculatively to learn whether it has effects.

Safety of prefixes alone does not justify erasing calls or constant folding.
Termination needs progress. Consistency needs agreement between executions,
even across worlds in the claimed range. A conditional theorem per world
cannot supply that agreement by itself.
