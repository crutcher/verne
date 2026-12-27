# Move a question in either direction

*Proved.* **Eight of ten with the published machinery. Nine after
exposing primitive guards.** No change to the step. Two unknowns
cost nothing in the general proof. Its input type is a parameter
(*read*, `unknown-base/src/Discover.antt:100–109`). Use a pair.

*Proved.* Pairs worked on five of six binary rows before the extension.
*Guess.* Spend the new lemma on guards. They block even a four-move
call, and a loop still has to handle decisions inside its body.

*Ran.* From the root run `docs/frontier/rfc02/round-1227/unknown-input/round3/run.sh`. I committed
`docs/frontier/rfc02/round-1227/unknown-input/round3/DRAW.md` before inspection (`c6a47a458`). I sampled
exported functions in seven Julia 1.14.0-rc1 scalar source files,
at most 24 lowered statements, four strata, seed 37. Both arguments
vary independently. This sample cannot estimate coverage across Base.

*Proved.* A pass here means an interpreter-free AnTT expression for
the exact ending on **every** input of that signature in the exported
image. As for the published `sign`, I wrote the expressions by hand.
The old serialized format stays unary. `Baseline.antt` checks four
direct reductions and four one-question trees from `learn`.

| Draw | Inputs | Result |
|---|---|---|
| isnegative | Int64 | Direct signed comparison |
| zero | Int64 | Direct constant |
| digits | Int64 | Open. Loop and vector contents |
| fldmod1 | Int64 × 2 | Internal division guards. Passes with extension |
| firstindex | Int64 × 2 | Split on dimension, including BoundsError |
| bitwise OR | Int64 × 2 | Direct word operation |
| << | Int64 × 2 | Split on direction |
| iterate | Bool | Direct tuple |
| size | Bool × 2 | Split on dimension, including BoundsError |
| min | Bool × 2 | Split plus four-case check of masked comparison |

## The guards that never vary

*Proved.* `Guard.pull` follows by two Boolean cases. For any continuation
`k`, move the question **out** when one arm throws, or **in** when
both arms share a constructor.

```
k (if q then a else b) = if q then k a else k b
```

*Proved.* `Table.table` follows the priority of the binary intrinsic
dispatcher for **any** operation, type, operands and continuation.
It splits the eight quotient and remainder entries and leaves the
others alone (*read*, `Bits.antt:75–98`, `Intrinsics.antt:83–96`).
`Lookup.certify` extracts the operands and checks the continuation
against the actual move at each site. This covers one dispatcher in the
445-entry definition at `0837c2900`.

*Proved.* Outside the draw, `Division` solves `div(1,x)`, then
`div(x,y)` and `rem(x,y)`. At (−2⁶³, −1) only the quotient throws.
`Template` recovers both entire states from two closed runs per method.

*Proved.* In `fldmod1`, Julia first excludes zero divisors and that
exceptional pair. Then it **changes the dividend**. Even so, both
later primitive checks always succeed when reached. No two valid
runs can disagree there. `Collapse.result` removes both checks from
the result for a budget of 337 moves.

*Proved.* `Scan.sites` sees both guards on (5,2) by looking at the
callee. Two more runs filter ordinary branches. `Scan.six` recovers
exactly the cuts I chose by hand. At two `ifelse` calls, moving the
test inside the Int64 tag lets dispatch continue once. The proof
between cuts is still manual (`Floor.antt`, 193 lines).

*Proved.* `Wall` finds identical endings for `digits(7)` and
`digits(37)`. Follow their references in the two heaps and the
backing cells are `[7]` and `[7,3]`. *Guess.* Build the observer for
array contents before saving loops.

*Ran.* All 52 native comparisons passed, including 16 outside the
draw. Throws compare exception type. The all-input proofs trust
the export. The command took 65.54 seconds. AnTT with `--no-cache`
rechecked 102 dependency modules and accepted 2,628 declarations
without holes in 21.40 seconds.
