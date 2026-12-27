# Issues worth filing

## 1. Moving an argument with its parameter changes Julia dispatch

*Ran.* Julia 1.14.0-rc2 selected the specialized method with Bool
last and the fallback with Bool third. Run each definition and its
call in a fresh process. [The driver](./run.ts) 62–74 also
compares subtype and membership. Run `nice -n 19 bun docs/frontier/rfc02/round-1227/subtype-judge/run.ts 0`.

```julia
const U = Union{Int8,Int16}
f(xs...) = false
f(::Union{T,S}, ::Union{T,S}, ::Union{T,S}, ::Bool) where
    {Int8<:T<:U, Int8<:S<:U} = true
f(Int16(0), Int16(0), Int16(0), false)
```

For the second process swap the last two declarations and the last
two arguments. Both variables must include Int8. Neither can be used
twice for Int16 under the diagonal rule. Both calls should miss.

*Read.* rc1 `src/subtype.c` 2249–2272 and 2413–2421 skip work after
two repeated comparisons. *Guess.* The shortcut explains the flip.
The rc2 source path responsible has not been isolated.

**First step.** Add this permutation and the three-label invariant
case in [the first report](REPORT.md) to the same regression suite.
Check fixed tuples and unbounded tails separately.

**What would end it.** Both permutations miss, the two-argument
positive control still hits and the invariant counterexamples fail
inclusion. Require a justification for any remaining shortcut.
*Proved.* Raising a universal cutoff cannot suffice in the set model
([Omitted.antt](./src/Omitted.antt), `shorter`, `full`).

## 2. Generate a call from the parameters already fixed by earlier arguments

*Ran.* On the second Base draw, more constructors alone closed 28
of 39 opens. One gap persisted with both required values in the
library. A list with element type `Base.LinkedListItem{Int}` needs
an item of that very type. [The manual replay](./base/manual.jl)
works. The proposal loop in [judge.ts](./base/judge.ts) 27–53
changes one position or repeats one value.

**First step.** Index pure constructor recipes by output head and
parameters. Carry earlier projections forward. Try the matching item
before unrelated alternatives. Keep the whole-call check independent.

**What would end it.** Retire the hand-picked pair when generation
finds it. *Guess.* Keep the larger change only if it closes more gaps
on unseen generics at equal proposal cost and every new witness
survives replay.

## 3. Make method signatures portable regression fixtures

*Ran.* [calls.jl](./base/calls.jl) copies stored heads onto
private methods, verifies their trees and calls them with harmless
bodies. This lets a test exercise dispatch on a pointer without
calling a memory operation. The sample still uses method indices.
*Read.* Incomparable methods have unspecified relative order
(rc2 `share/julia/base/runtime_internals.jl` 1785–1787).

**First step.** Key each fixture by callable and full stored type
tree with bound variables numbered by scope. Keep exact object
identities where equality loses tag information. Report a changed
head separately from a changed result.

**What would end it.** Replay the same fixtures on a second build
with reordered methods. Accept only unique matches. Drop automatic
matching if it ever pairs two different scopes or silently loses a
case.

## 4. Check that projecting a parent type preserves inner binders

*Ran.* In [scope.jl](./base/scope.jl), an element type contains
two bound variables. Projecting a vector to its parent replaces the
parent's second formal with rank one. My first implementation made
that replacement inside the element type too. It claimed a common
element parameter. Julia correctly chose the fallback. Run each of
`query`, `call`, `X` and `Y` as the sole script argument. The outputs
are false, false, true and false.

*Read.* [cover.ts](./base/cover.ts) 17–31 now substitutes all
parent parameters in one traversal and skips the inserted trees.
The example stays open. The judge cannot yet produce a nested
element that separates these two invariant parameters.

**First step.** Check projection against the reflected parent of
closed instantiations, varying binder depth and parameter order.
Ask AnTT to show that no traversal visits an inserted tree again.

**What would end it.** A checked substitution law and a replay that
uses the element witness to rule out the shared parameter. Keep the
case as a regression even though the sampled scores never moved.
