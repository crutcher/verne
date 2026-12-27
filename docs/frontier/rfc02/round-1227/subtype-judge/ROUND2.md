# 201 of 240 new Base comparisons had a certificate

*Ran.* On 120 unseen Base functions, the frozen judge decided **83.75%**
of directed questions. All 201 decisions agreed with Julia 1.14.0-rc2.
All 109 no witnesses hit a copy of the left method and missed the right.
There was no disagreement to explain. Julia answered no on 36 of the
39 opens. **Finding values was the main gap.** See the [ledger](./base/ledger.tsv).

| Second draw | Yes with cover | No with call | Open |
|---|---:|---:|---:|
| Compatible arities | 19 | 40 | 21 |
| Nonbottom intersection | 73 | 69 | 18 |

*Ran.* I found an actual argument list hitting both copied heads for
67 pairs. The judge decided 130 of these 134 directions. This subset
favors types the value library knows.

## How to judge a pair

*Guess.* Keep the common meaning. Every argument list admitted by A
must fit B, with fresh choices for each list. Use different evidence
in each direction. A yes maps whole families of calls. A no needs one
inhabited point. Neither failure implies the other answer.

*Read.* I took the other team's warning about simplification
(`docs/frontier/rfc02/round-1227/subtype-meaning/REPORT.md` 70–74). [shape.jl](./base/shape.jl)
15–52 reads the stored tree with binder depth. [cover.ts](./base/cover.ts)
75–276 walks declared parents with actual parameters. An invariant
argument fixes the whole parameter. A repeated unpinned bare variable
needs a common concrete tag. A tail can reuse a cover when its right choices
are independent. [judge.ts](./base/judge.ts) 27–74 proposes short
words, then checks both whole signatures independently of Julia's
answer. Missing either certificate leaves the question open.

*Proved.* In [Witnesses.antt](./base/src/Witnesses.antt),
`copy_cover` and `copy_separate` explain first draw 32, `copyto!`.
Two arrays sharing an element parameter fit two independent array
slots. Copy the parameter twice. Conversely `Int[]` and `[]` force
Int and Any. Only the reverse exclusion assumes uniqueness of the
observed parameter. The translations are by hand. The general judge
has no proof.

## What closed the gaps

*Ran.* The first draw gave 230 decisions. Seven extra values closed
eight gaps. Two rules for representation kinds and union heads closed
the last two. I froze this version at `ea9a9e115` before the second draw.

*Ran.* On the 39 new opens, **one-argument constructors** were the
largest single addition tested. Ten recipes including `Val(0)`,
`Ref(0)` and `QuoteNode(0)` settled nine. No-argument constructors settled
eight and type objects seven. These groups differed in size. All
recipes together settled 28.
Six type rules alone settled seven. Two tied for the largest individual
gain, two directions each. One admits independent lengths in nested
tuples. The other distributes a local invariant binder over a union.
Together all changes closed 36 gaps, reaching 237/240 on seen data.

*Ran.* [manual.jl](./base/manual.jl) separates the last two
negative directions. Row 35 needs a list and its matching item to
change together. Row 47 admits a vector type where the other method
requires memory. *Proved.* For the positive direction of 47 in the model,
`wrap_cover` copies the element and memory kind, chooses length one
and Int64 indices, then selects the same memory arm.

*Ran.* **My judge was wrong outside the draw.** In
[scope.jl](./base/scope.jl), two empty vectors have different
element types. A triple of Val objects fits just the first type. Julia
correctly misses a method requiring one shared element type. My old
parent substitution wrote the vector rank into an inner binder and
said yes. Simultaneous substitution now leaves this open. All saved
certificates were byte-identical across the fix.

## Scope and replay

*Ran.* From the root, `nice -n 19 taskset -c 10,11 sh docs/frontier/rfc02/round-1227/subtype-judge/base/check.sh`.
See [instructions and certificate lookup](./base/README.md).
[The rule](./base/DRAW.md) was committed before inspection.
8,283 methods on 2,509 functions yielded 927 eligible generics.
Each draw took one pair per function, both directions, 40 by arity
and 80 more screened by intersection. Each subtype question used a
fresh process. [calls.jl](./base/calls.jl) 39–93 rechecks the
copied signatures and invokes inert bodies in both replay orders.

*Read.* Signature inclusion is one step of ordering (rc1
`src/subtype.c` 7838–7855). Intersection can overestimate overlap
(rc2 `share/julia/base/runtime_internals.jl` 1225–1231). This measures
neither call frequencies nor final method selection.

*Guess.* Build a type-directed supplier of small values next. Preserve
shared parameters when choosing subsequent arguments. Keep a separate
checker for covers before relying on yes answers.
