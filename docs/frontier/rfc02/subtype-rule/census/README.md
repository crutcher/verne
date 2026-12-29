# Does any method need the exception?

No stored definition in this count distinguishes the rules. We count
definitions, including a second definition of the same signature. We
ask about direct changes to accepted arguments. An effect on compilation,
method order or a call to another function could escape this test.

| Julia 1.14.0-rc2 | Definitions | With a type variable | Can repeat without an invariant use | With a lower bound | Same variable mentioned twice and bounded below | Two ordinary uses and bounded below |
|---|---:|---:|---:|---:|---:|---:|
| Base | 17,820 | 7,539 | 284 | 25 | 3 | 0 |
| 63 standard libraries | 20,778 | 10,905 | 65 | 0 | 0 | 0 |
| [1,163 yardstick programs](../yard/) | 614 | 33 | 1 | 0 | 0 | 0 |

A lower bound here means one other than `Union{}`. All three close cases
are `convert(::Type{T}, x::T) where T>:L`. The type argument fixes T.
The value uses it once. L is `Missing` or `Union{Missing,Nothing}` in
`base/missing.jl` lines 68–69, or `Nothing` in `base/some.jl` line 34.
Neither rule loses a call here. For example `convert(Union{Missing,Int}, 1)`
can still return 1. U027 defines `first_of(t::Tuple{T,T}) where T`.
It has two uses and the default lower bound.

## Where the choice would cost calls

These are rule predictions for `(::T,::T)` with the stated declarations.
The code in [tests.jl](tests.jl) and [selector.jl](../challenge/selector.jl)
measures Julia separately.

| Declaration | Arguments | Simple | Middle |
|---|---|---|---|
| `T>:Int` | `(1,1)` | yes | yes |
| `T>:Integer` | `(1,1)` | no | yes |
| `Number<:T<:Number` | `(1,2.0)` | no | yes |
| `S,T>:S` | `(1,"")` | no | yes, choose S and T as Any |
| `S<:Int,T>:S` | `(1,"")` | no | no |
| `T>:Type{Int}` | `(Int,Y)` | no | yes, preserve the class of Int |

Here `Y = Union{U,V} where {U<:Int,V<:Int}` compares equal to Int.
Its actual type is `UnionAll`. The actual type of Int is `DataType`.
No concrete T covers both. In the last row the middle rule still
rejects `(Int,Float64)`. With a fixed body the middle rule loses no
call relative to the simple one. Its cost is that weakening a bound
can lose calls.

[relax.jl](../challenge/relax.jl) uses the same two slots for
`T>:Union{Int,Float64}`, `T>:Int` and `T>:Float64`. On both versions
the first method admits each of `(1,1)`, `(1.0,1.0)` and `(1,1.0)`.
The second admits just the first list. The third admits just the second.
The middle rule keeps those results. The simple rule changes only the
first method and rejects all three lists there.

## How to audit the zero

[Compare.necessary](../src/Compare.antt) shows what a lost call would
need for a fixed encoded body. The middle rule would have to admit it
with two or more ordinary uses, no invariant occurrence and a lower
bound that no concrete type covers. Even one concrete type covers
`Union{}`. So a nontrivial lower bound is necessary. The theorem
does not check the Julia code that counts possible uses.

Run [methods.jl](methods.jl) in a new process with
`JULIA_LOAD_PATH=@stdlib` and the Julia flags in the [driver](../check.sh).
It requires every entry in `Sys.STDLIB` in sorted order. It walks the
ordinary method table with `Base.visit` and counts each stored method
object installed by that point. This includes constructors, generated
helpers, closures, keyword methods and superseded entries still present.
The owner is the root module of the definition, even for extensions of
a Base function. The library group includes REPLExt and SparseArraysExt.
The driver excludes Main. [methods.tsv](methods.tsv) shows Core and
Compiler separately. Neither adds a lower bound. This is one 64-bit
installation. Other platforms, optional extensions with absent triggers,
special method tables and source discarded before storage are outside it.

[count.jl](count.jl) follows bound variables by identity. It starts a
count at every binder, including those inside parameters and bounds.
The first two columns after the unit count binders and possible ordinary
repetitions without invariant uses. The other five concern variables
with a lower bound. They count all such variables, two written mentions,
two possible ordinary uses, and the split of the last count by whether
an invariant use exists. The methods rows count a method once per column.
The variables rows count binding sites in the expanded signature tree.
Below the summary are all 25 definitions with a lower bound.

Tuple positions add. Alternatives take the larger count. A tail of
unknown length can supply two uses. Each bound has a separate count.
Type parameters outside tuples can fix the variable and do not contribute
ordinary uses. These are upper bounds. We need no feasibility test when
even the upper bound gives zero candidates. The wider mention count also
checks for repetitions in invariant positions. A single written use
inside a tail can repeat, which is why the ordinary count matters.

As an independent check, [sources.jl](sources.jl) parses 541 installed
Julia source files under Base and the libraries, skipping directories
named `test`. It uses Base's syntax version. All twelve named lower
bounds and four anonymous forms such as `Type{>:Missing}` occur at
the same sixteen locations as the 25 stored methods. Two loops create
three methods each. Five optional arguments add a second method each.
[sources.tsv](sources.tsv) also lists the thirteen ordinary comparisons
and six direct constructor occurrences for inspection. No chained
bound appeared. This check sees syntax before macro expansion. A macro
can still manufacture syntax that never appears literally.

## What the Julia tests would need

[tests.jl](tests.jl) records [today's observations](tests.txt).
These are proposed changes for the simple rule, with line numbers in
1.14.0-rc2. No modified Julia suite was run.

* In `test/subtype.jl` line 98, negate the inclusion test. The stored
  `T<:S<:T` forces equality in range. Two uses require concrete S.
  The list `(Int8(1),1,2)` would need S to cover two types.
* At 158–159, let L be `Tuple{T,T} where Number<:T<:Number` and M
  be `Tuple{Number,Number}`. Julia retains the binder. The simple
  rule makes L empty. M admits `(1,2.0)`. With equality by admitted
  lists and invariant vector parameters, negate `Vector{L} <: Vector{M}`
  and expect `Union{}` for both intersections at 1162–1163. Even a
  vector whose element type is empty can have length zero. These three
  consequences depend on carrying the rule into parameter equality.
  The model does not compute Julia intersections.
* Negate both inclusion tests at 173–174. No concrete X covers `Integer`.
  The tail with `X>:Integer` accepts lengths zero and one. Even two
  Ints fail. Add all three lengths. Keep the self-comparison at 141–142
  and the invariant vector tests at 178–185. Keep the intersection
  at 1096–1098. Its common tail can also have at most one element.
* Keep the equal pair at 1717. Expect `MethodError` at 1718 for
  `f26453(1,"")`. At 1721 require mutual inclusion with the ordinary
  diagonal. The inclusion at 1714 now has an empty left side. Add an
  inhabited test with `A>:Int` and an Int third argument. Line 1720
  tests reading T. Retain its `UndefVarError` until there is a separate
  decision on exposing a unique witness to the method body.
  At 3877–3881, X also becomes empty. Its inner lower bound contains
  tuple values of different concrete types. Add a case using `Int`
  in place of `Integer` to keep a test with a witness.
* Keep **both** inclusions in `test/core.jl` lines 9188–9189. For
  `(::Union{Int,T}, ::T) where T>:Integer`, preserve the Int alternative.
  It spends no use of T. Accept `(1,"")` and reject `(1.0,"")`. Today
  rc2 stores `(::T,::T)` and accepts both. With `T>:Int` it already
  keeps the alternative. A change to the repetition test alone would
  reject both calls in the Integer case. Review union construction as
  well as subtyping and intersection.

In short, change five direct expectations at 98, 173, 174, 1718 and
1721. Revisit three more inside vectors if equality follows admission.
The middle policy keeps those eight expectations, including the strict
inclusion in #26453. It still changes #2886 with a narrow bound on S.
Both rules need regressions for that fault and for
[the laws](../challenge/union.jl).
