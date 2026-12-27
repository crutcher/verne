# Two copies fit. Three expose a contradiction.

**Add this regression to #540.** The [written correction]
tests a concrete member twice when a right variable has a lower bound
(*read*). Two such variables can each take one copy of the same third tag.

```julia
U = Union{Int8,Int16,Int32}
Y = Tuple{Vararg{Union{T,S}}} where {Int8<:T<:U, Int16<:S<:U}
```

**My verdict** (*guess*). Reject `Tuple{Vararg{Int32}} <: Y`. For two
Int32s choose T = `Union{Int8,Int32}` and S = `Union{Int16,Int32}`.
Three force a repeat. A repeated variable must be concrete, so here
it can only be its lower bound (*read*, rc1
`doc/src/devdocs/types.md:343–348,414–422`). Two comparisons alone
cannot see this. The patched binary remains untested.

**Ran on stock rc2.** Both the inclusion and the triple pass. Require
one element by writing out the first slot of Y. Call this W. Add
`Nothing` to that slot alone to get Z. Both accept the pair.
**W accepts the triple, `W <: Z`, Z rejects the triple.** This breaks
Julia's documented law for `isa` (*read*, rc2 `base/operators.jl:11–12`).

## A finite test for every length

**Kill test.** I committed `2cdd7cf45` before probing. Two tails equal
after clipping each tag at k+1 copies but differing in membership
would kill the idea for k diagonal variables. Two helpers attacked it
without seeing my reasons. [Earlier work]
counted matching choices. Here only single uses need counting.

**Proved in [Tails.antt](./src/Tails.antt).** Count occurrences of
each of finitely many tags. A plan gives each tag a quota, possibly
infinite. A signature accepts the union of its plans. Suppose d bounds
all finite right quotas. Inclusion holds exactly when **each left plan
fits under one right plan** in every coordinate (`dominate`).

Use every finite allowance on the left and d+1 copies of each unlimited
tag. A reply covering that one word must have unlimited room wherever
the left does (`exact`). Clipping inputs at d+1 preserves right membership
(`bounded-test`). The bound matters. On one tag, all finite quotas
together cover every finite word. None covers an unlimited plan.

**Translation** (*guess*). For independent variables in a homogeneous
tail, a closed arm takes its tags freely. A variable with bottom lower
bound can take one allowed tag forever. A concrete lower bound gives
its own tag forever or one other allowed tag once. Sum the grants.
Thus we can take d ≤ k. This leaves out shared prefix variables,
length variables, invariant positions and dependent bounds.

**Ran [tails.jl](./tails.jl).** The checker reduced Julia's 128
arguments at `test/subtype.jl:1587–1597` to one Int64 and one Float64
for membership. Both lengths fail. It accepted both comparisons
with unbounded tails at lines 3463–3466. Drop the lower bounds from Y.
rc2 calls the result equal to `Tuple{Vararg{U}}`. The checker returns
one of each tag. Julia accepts that tuple on only one side.

**Ran.** For both signatures with two variables, I tried 0–4 copies
of each tag in order, 125 tuples apiece. Clipping to three changed
no rc2 answer. The model disagreed with rc2 only on three and
four Int32s against Y. Both passed on rc2.

## Put this in front of dispatch

**Ran.** L = `Tuple{T} where T` and R = `Tuple{Any}` both fit `Type{R}`.
For both Base `vcat` and `hcat`, rc2 puts the exact key for L,R below
`Type{R}...` and that signature below the homogeneous method,
yet denies the first is below the last. Ordinary `vcat(R,R)`,
`vcat(L,L)` and `vcat(L,R)` give three different element types.

**Off topic** (*ran*). The intersection in `subtype.jl:1087–1095`
accepts the empty tuple even though the first operand requires an
argument. Its own TODO asks for a tighter test.

**Next** (*guess*). Reverse the [proposal to copy #1140].
For direct arguments, one `UnionAll` and one `DataType` refute the
claim that the class fits the method. This says nothing about
`isa` on a packaged tuple.
Require a covering plan before reusing a method for an entire class.
Otherwise show a separating call or fall back to exact keys. Start
with these two methods (*read*, rc2 `base/abstractarray.jl:1708–1711,1998,2048`).

[One command from the checkout](./README.md#replay-round-two).
