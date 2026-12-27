# Let a better method win. Keep working calls unambiguous.

**One tool. Ask two questions.** Can any working call lose its winner
to ambiguity? Which specific answers does a caller rely on, including
“no method”? *Proved* in the model below, protecting every winner's
identity and every negative answer rules out **every distinct addition**.
Choose a call with a fresh direct child in each open position and
the specified type elsewhere. The addition wins. Either a winner changes
or a failed lookup starts working.

## When can a working call become ambiguous?

*Proved* in [Lib.antt](./round3/src/Lib.antt), `exact`, `resolution`
and `noBoth`. These two guarantees for one addition are equivalent.

1. With **arbitrary clients**, every previously successful lookup
   still succeeds. The winner can change.
2. With clients whose methods each require a fresh concrete type they
   own, every winning **client method** keeps winning.

Take the old signatures that cover the whole addition. In each argument
position take their narrowest constraint, starting at Any. For **each**
position open to a fresh subtype, check that **all the other positions**
already equal the addition. If that fails, replace the open position
in the computed signature with a fresh child. That one client method
wins before and becomes ambiguous after.

An old winner that crosses the addition must be narrower somewhere
and broader elsewhere. The narrower
position admits a fresh subtype. The broader one fails the test, since
the winner had to beat every covering method.

This needs fixed arity, ordinary names under single inheritance,
pointwise specificity and all calls including fresh direct children.
It need not work on a restricted call range. *Ran.* An independent
finite search agreed on 2,304 comparisons. It found a new ambiguity
in 1,472 of them.

## What happened in Julia

*Ran.* [The checker](./round3/check.jl) adds registered winner or
applicability questions to the first guarantee. [Draw fixed in advance](./round3/PLAN.md).
Across nine standard libraries and the three adjacent upgrades from
1.10.11 through 1.12.6 and 1.13.5 to 1.14.0-rc2, I tested 37 plain
candidate additions and nine complex controls. The comparison uses the newer
table with and without each row. [Individual calls and reasons](./round3/results.tsv).

| Protection | Safe | Break | Unknown |
|---|---:|---:|---:|
| Keep every winner for all clients | 0 | 32 | 14 |
| Keep successful lookups unambiguous | 16 | 16 | 14 |
| Also protect command interpolation's question | 15 | 17 | 14 |

The nine controls and five complex overlaps were refused. Of 16 passes,
eleven had only concrete slots and five protected open slots.
For all 18 plain rows whose names resolved in the older release, I
checked absence there and tested each addition first. All three verdicts agreed
across orders. The other 19 had unresolved names. Julia replayed matching
signatures on fresh functions. Translation and runtime agreement are
empirical. A witness gives argument types. A winning body can still throw.

**The extra break is real.** *Ran.* I installed rc2's two Markdown
iteration methods separately in 1.13.5, in both orders.

- Adding `iterate(::MD)` changed a negative answer used by the same
  `arg_gen` method. On Julia's test document, command interpolation
  changed from **one argument to three** with both methods. An empty
  document went from one empty argument to none. Entry alone threw
  on continuation for the nonempty case. No command was executed.
- Adding `iterate(::MD, ::Any)` made a probe client's direct
  `iterate(document, cursor)` ambiguous, cold and warm. Qualifying
  the client method's first slot with `MD` kept it working.

*Read* rc2 `Markdown/src/parse/parse.jl:38–39`, `Markdown/test/runtests.jl:668`,
`base/cmd.jl:597–607`, `base/essentials.jl:1625–1627`.

*Ran.* Seeding one MersenneTwister from another changed winners and
cured a `MethodError`. A separate integer applicability alert for
`unix2datetime` arose only when adding last. Both releases accepted zero.

*Guess.* Authors can use a replayable ambiguity. A veto on every change
would block fixes. Collect negative questions automatically and replay
the whole update before calling a potential loss a regression.

*Ran.* The [replay](./round3/README.md) took 63 seconds, including 11 AnTT declarations
checked without holes or cache reads. From the root run
`nice -n 19 taskset -c 19 bun docs/frontier/rfc02/round-1227/may-i-add/round3/run.ts`.
