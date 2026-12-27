# Compare the calls a signature accepts

**Yes for a fragment. One piece of syntax must survive until binding.**
My proposal (*guess*) is that A is below B if every argument list A
accepts also fits B, in every allowed extension of the type tree.
Record when arguments must have the same concrete tag. Then arm order
can be forgotten for inclusion. What the method body can read is
a separate question.

## Why union over substitutions fails

Let `U = Union{Int8,Int16}`. Only B has the extra `Ref{T}` arm.

```julia
A = Tuple{Union{T,Ref},Union{T,Ref}} where T<:U
B = Tuple{Union{T,Ref,Ref{T}},Union{T,Ref}} where T<:U
```

On Julia 1.14.0-rc2 the instances are identical at bottom, both tags
and U (*ran*). Yet only B accepts an Int8 and an Int16 together.
Its method returns U. Even `A{U} <: A` is false.

Assuming `Ref{t}` lies in `Ref` for every t, the two families of sets
are pointwise equal. **No binder given just that family can distinguish
them** (*proved* in `Checks.antt`, `no-family-binder`).

Keep the diagonal rule. Two ordinary uses of T on a chosen alternative
require one concrete tag, unless the stored signature mentions T
inside an invariant parameter, even on an unused arm. A bare bound
`S<:T` is no pin. This fragment allows bottom or a concrete lower bound
(*read* rc1 `doc/src/devdocs/types.md:343–348,414–422`,
`src/julia_internal.h:1454–1466`, `src/subtype.c:2004–2016,4848–4867`).

## A finite test for arbitrarily many future tags

Split unions in ordinary argument positions. Each alternative asks
for sets between bounds. An ordinary argument contributes its singleton
tag. An invariant `Cell{P}` requires equality with the **whole** P.
Use two inclusions for equality. For a diagonal T also require T below
its first singleton. All constraints now compare unions of sets.

The following result is *proved* for this normal form. Look at one
tag at a time. A column of bits says which sets contain it. Include
a generic probe for each open name. Its bits must hold at every
descendant. If every column admits a witness for one fixed alternative,
they fit together. Set every child bit that is set at its parent. This
preserves every inclusion between unions (`Columns.antt`, `Cover.antt`).

Fix the named probes, argument tags and invariant bits there. Allow
independent fresh leaves in any finite number. For each left alternative
add **one leaf per allowed pattern it can accept** at each open name.
If the fixed probes fit too, this is a possible left case containing
every column that can occur for that alternative. One right alternative
must cover them all. Otherwise one blocking column per right alternative
suffices. Every single bit satisfies P ⊆ Q or Q ⊆ P. Two distinct
tags can defeat both orders in one call.

`Open.antt` proves both directions in `decide`, and transitivity
in a fixed observation space. `Certificate.antt`
extracts the counterexample. `Rows.antt` and `Heads.antt` cover two
ordinary arguments and one invariant cell, one open root, one named
leaf, two variables and dependent bounds.

**Eight random pairs, both directions, seed 540** (*ran*).
Whole-set enumeration, AnTT and rc2 agreed on 5 yes and 11 no.
All eleven counterexamples separated both tuple membership and
direct applicability. `Sample.antt` checks the answers independently
of the generator (*proved*). This tiny sample gives no coverage estimate.

The totals hid a translation error. Under `S<:T` Julia stored
`Union{T,S}` as T in three heads (*ran*). In head 12 this creates a
diagonal and rejects a mixed call. The raw and stored formulas differ
(*proved* in `Checks.antt`, `before-after`). The comparison now checks
the stored forms of types and methods.

## Which answers to change

I *ran* `laws.jl` on rc2. The [ordinary-tag results](./METHOD.md#hand-translations-and-limits)
are *proved* in `Checks.antt`. The translation from Julia is by inspection.

| Question | rc2 | Model |
|---|---|---|
| #540, three overlapping cubes | yes | **No.** The three distinct tags together miss every cube. |
| #2743, second triple | no | **Yes.** In `(T,S,Tuple{T})` with `S<:T`, the last T still counts against Any. The first two tags agree. |
| #2757, invariant Pair | no | **Yes.** Any pair of type parameters fits `Pair{C,B} where {A,B,C<:Union{B,A}}`. Choose A = Any and copy both parameters. |

Two proposals go beyond the checker (*guess*, observations *ran*).

* In #1142's second example the same call missed cold and hit after
  building an equal type. Keep **yes** in both histories and in
  `lost-yes.jl`. The bare A arm covers every unary tuple on the left.
  On the right A is invariant, so Any is legal and gives that same
  class. In #2743's first triple S = T = Any covers all unary tuples
  too. I ran plain rc2 and *read* the repair result in
  `given/lost-yes.jl:1–9`.
* `L = Tuple{T} where T` and `R = Tuple{Any}` compare equal but have
  different runtime tags. Passing L and R fits `(Type{R},Type{R})`
  and fails `(T,T) where T`. **Reject rc2's inclusion of the first in
  the second.** Keep exact objects for reads. A packaged tuple loses
  information direct arguments keep (*read* rc1 `src/jltypes.c:2825–2849`,
  `src/subtype.c:2524–2534,4332–4341,4377–4379`).

**Even one path can lack least parameters.** `Box{Int8}` fits
`Box{Union{S,T}} where {S,T}` with either slot bottom and the other
Int8. Assigning bottom to both fails. The method applies but a read
throws `UndefVarError` (*ran*). `Checks.antt:no-least` proves the obstruction.
`Least.antt:criterion` reduces checking a proposed least witness
to each probe with its parent's bits retained (*proved*).

## Replay and first use

I *ran* these from `docs/frontier/rfc02/round-1227/subtype-meaning` with the [paths here](./README.md).
AnTT checked 180 declarations without holes. Julia warned of unused S
in heads 0 and 9 after simplifying their unions.

```sh
nice -n 19 timeout 110 antt check --no-cache -j 2 --process-memory 4GiB src
nice -n 19 bun pairs.ts
jl() { nice -n 19 julia -O1 --startup-file=no --threads=1 "$@"; }
jl laws.jl
jl history.jl plain
jl history.jl primed
jl given/lost-yes.jl
```

First extend `shapes.jl` to export stored signatures (*guess*). Supply the tag
tree, invariant positions and binder scopes. Return unknown for
unsupported shapes including nested type objects and unbounded tails.
A left observation missing from the right after a checked yes would
refute the translation. When no least assignment exists, keep the match
and refuse a disputed read.
