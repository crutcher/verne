# Which argument lists does a Julia method accept?

**Use one concrete type at two ordinary uses of a variable.** Keep that
rule even when the variable has a lower bound. Across 39,212 stored
method definitions we found no direct cost to either choice.
Relaxing a bound should keep every call. For two direct uses like
`(::T,::T)` that law tells us how far we can go. Keep the usual
answers for `Union{}` and concrete lower bounds. If a lower bound
admits whole actual types, the simple rule then admits as many calls
as possible. It still costs some calls in Julia's tests.

## The rule in ten lines

1. Ask about a whole argument list. For `f(1,2)` test `(1,2)` against the signature of f.
2. Choose each `where` variable once per list. For `Int<:T<:Real`, `T=Int` works and `T=String` fails.
3. Match ordinary slots by membership. For `::Real`, 1 fits because `Int <: Real`.
4. Match `Type{X}` by equality of type objects. `Int` fits `Type{Int}` even though `typeof(Int) == DataType`.
5. Expand the tail to the actual length. `Vararg{T}` uses T zero times in `()` and twice in `(1,2)`.
6. Pick a matching alternative of each union. In `(::Union{Int,T},::T)` the list `(1,"")` can use T just once.
7. Add ordinary uses through tuples. Count each bound separately. `Tuple{T,T}` uses T twice, but `(::S,::T) where {T,S<:T}` uses it once outside the bound.
8. An invariant occurrence anywhere switches off the repetition test. `(::T,::T,::Vector{T})` accepts `(1,2.0,Real[])` with T fixed to Real.
9. Otherwise two or more uses in one count require one concrete T. `(::T,::T)` accepts `(1,2)` and rejects `(1,2.0)`.
10. `A <: B` means every list fitting A fits B. `Tuple{Int,Int}` lies below `Tuple{T,T} where T`.

A concrete choice is an actual type such as `Int` or `Vector{Real}`.
A tuple is concrete exactly when all its elements are concrete.
Substitute a free variable before testing it. Neither `Union{}` nor a
test for equality with a type object supplies a concrete choice.
An invariant position such as the T in `Vector{T}` requires an exact
parameter when visited. Its mere presence switches off step 9 even
in a skipped alternative.
This is a proposal for method admission. Choosing between applicable
methods and reading T in a method body are separate questions.

## Five rulings

Write D for `Tuple{T,T} where T`. Each witness below uses separate
functions before making methods compete. The [programs](rulings/)
and [observations](results/rulings.txt) distinguish calls, tuple
membership, inclusion and intersection. Here Julia means 1.14.0-rc2.

| Issue | Ruling and witness | What Julia does |
|---|---|---|
| #1140 | Let `X=Vector{Int}` and `Y=Vector{S} where Int<:S<:Int`. Both fit `Type{X}`. Their actual types differ, so `(X,Y)` rules out inclusion of the two type tests in D. | Reports inclusion. The direct calls separate them. Passing both through `Ref{Type{X}}` changes the result again. |
| #2886 | `Tuple{T,T} where {S<:Int,T>:S}` equals D. Choose `S=Union{}` for the reverse. Both must reject `(1,"a")`. | Reports equality. Only the first method runs. Reading T there throws `UndefVarError`. |
| #2285 | `(::S,::T...) where {T<:Real,S<:T}` accepts `(1,2.0)`. Replace S by T and the call fails. | Gets both calls right and reports equality. |
| #3503 | `(T,T,Ref{S})` with `T<:Union{Int,String}, S<:T` requires two Ints or two Strings and a Ref. Two arguments below one `Vector{U}` fit D. `(1,2,Ref("a"))` and `(1,2)` refute the converses. | Misses both forward inclusions. The two tuple methods compete ambiguously on `(1,2,Ref(1))`. |
| #2819 | After `Type{A}`, tails of `Type{A}` and A are incomparable. Try `(Int,Int)` and `(Int,1)`. Both accept `(Int,)` and any positive number of copies of `Any`. | Gets incomparability right. Returns an empty intersection. The last definition wins on `(Any,Any)`. |

**Identity has a separate problem** (#3173). Two copies of D compare
identical but expose distinguishable `.var` fields. A compiled choice
between them tests equal to the first field twice. With `--compile=min`
the second test is false. See [identity.jl](rulings/identity.jl).

## Three laws in one program

Inclusion composes. Equal signatures admit the same lists. Adding an
alternative cannot lose a list. Try this in a fresh Julia process.

```julia
A = Tuple{T,T} where {S<:Union{},T>:S}
D = Tuple{T,T} where T
P = Tuple{Int,Float64}
v = (1,2.0)
(P <: A, A <: D, P <: D)                # (true, true, false)
(A == D, v isa A, v isa D)              # (true, true, false)
(v isa Union{A,D}, v isa Union{D,A})    # (false, true)
```

1.10.11 and 1.14.0-rc2 give those answers. The proposed rule gives
`(false,true,false)`, `(true,false,false)` and `(false,false)`.
[The full program](challenge/union.jl) reverses construction order
and tests real calls. Declaring a method on the single tuple argument
`::A` already stores D in its place. That call misses.

## Who pays for the choice?

| Source | Definitions | Can repeat without an invariant occurrence | Nontrivial lower bound | Both on one variable |
|---|---:|---:|---:|---:|
| Base | 17,820 | 284 | 25 | 0 |
| 63 standard libraries | 20,778 | 65 | 0 | 0 |
| 1,163 yardstick programs | 614 | 1 | 0 | 0 |

Count a variable tail even if written only once. Ignore the default
`Union{}` lower bound. Counting two mentions of any kind finds just
three bounded variables. All occur in `convert(::Type{T},x::T) where T>:L`
for `Missing`, `Nothing` and their union. The first argument fixes T.
The [census](census/) gives the locations, limits and proposed test
changes. The yardstick includes 224 conformance programs and 939
documentation examples. We count installed definitions, including redefinitions.
The count cannot rule out indirect effects on callers.

The middle rule asks what the lower bound admits. If one concrete type
can cover it, require a concrete choice. Otherwise preserve a single
class of equal type objects if the bound describes one. In other cases
allow abstract choices. With `(::T,::T) where T>:Real` it admits **every**
pair by choosing `Any`. Removing the lower bound loses `(1,"")`.
The simple rule admits **no** pair here, even `(1,1)`. Keep the explicit
`Int` alternative in step 6 even under `T>:Integer`. Erasing it would
wrongly lose `(1,"")`.

**Why even two Ints must fail.** Use `T>:Union{Int,Float64}`. Relax
that to `T>:Int`. Now only two Ints work. Relax it instead to
`T>:Float64`. Now only two Float64s work. A pair admitted before both
changes must survive both. No pair can. [Try the program](challenge/relax.jl).
Both versions admit `(1,1)` before the changes and lose it on the
second change.

[The general proof](src/Maximal.antt) fixes an upper bound and two
ordinary slots `(::T,::T)`. Keep the rule for `Union{}` and for every
concrete lower bound. Dropping the lower bound fixes the common actual
type of any admitted pair. If the lower bound admits whole actual
types, it accepts every value of any actual type it accepts at all.
We can relax it to each such type in turn. Every one must fit
inside that same common type. This gives exactly the simple
rule. The proof includes a counterexample if we drop the condition
about whole types. A test like `Type{Int}` can admit just some objects
of one actual type. We choose the same simple rule there for uniformity.

**Equal bounds show exactly what we give up.** Put `Number` on both
sides of T in `Tuple{T,T}`. Substituting `Number` literally admits
`(1,2.0)`. If erasing the binder were valid, relaxing the bounds would
carry that pair all the way to D. D must reject it. Every rule must
give up one of those steps. The middle rule gives up relaxation. The
simple rule keeps the binder and gives up substitution here.

## How far can a judge get?

| Ordered questions | Yes | No | Open | Disagree with rc2 where decided |
|---|---:|---:|---:|---:|
| Earlier 120 Base pairs in both directions | 95 | 145 | 0 | 0 |
| Fresh 25 Base and 25 library pairs, frozen before comparison | 31 | 43 | 26 | 0 |
| Same fresh questions after examining gaps | 34 | 66 | 0 | 0 |

[The 26 gaps](results/) needed 15 additions to the range of calls
alone, four changes to matching alone, four using both, and three
proofs. These counts measure questions. The last row reuses the second
sample. Sampling favours overlapping signatures. Neither sample
measures the frequency of calls.

## What is checked?

AnTT checks an explicit argument for a claim. For inclusion that argument
turns evidence that **any** list fits the first signature into evidence
that it fits the second. No familiarity with AnTT is needed to run it.
In the code a *tag* means the actual type, a *selector* means a `Type{X}`
test, an *arm* means one union alternative and a *head* means the outer
type constructor or the signature before the method body.

* [Rule](src/Rule.antt) proves the three laws for sets of lists.
  `Where` handles one variable. The encoding supplies the body, its
  counts and its invariant occurrences.
  [Cases](src/Cases.antt), [Exact](src/Exact.antt) and
  [Policy](src/Policy.antt) check the model examples.
  [Compare](src/Compare.antt) proves that the simple rule only removes
  calls from the middle rule for a fixed body. It proves which
  occurrences a loss would require in the census, the law about
  relaxing bounds for that same encoding, the conflict at equal
  bounds and the need to keep alternatives.
* [Decide](src/Decide.antt) answers both ways for a fixed list of
  inhabited concrete nominal types on the left against one variable
  tail on the right, bounded below by a finite union of such types
  and above by `Any`.
  [Stage B](STAGE-B.md) describes the algorithm.
* Across the two draws the [judge](base/) supplies 129 distinct
  conditional inclusions and 211 counterexamples. AnTT checks the
  inclusions on encoded signatures given the stated type facts.
  Julia replays each counterexample on copies of the methods in both
  orders. We have no proof of the search for counterexamples.
* We trust reflection, translation, the choice of where to require
  concrete types and facts about Julia's type declarations. No proof
  relates the whole model to Julia. The judge skips positive proofs
  with nontrivial lower bounds. No general algorithm for intersection,
  method ordering, static parameters or compiler behaviour follows.

## Repeat everything

Use Bun, GNU `timeout` and `xargs`, 64-bit Julia 1.14.0-rc2 with its standard
libraries and AnTT with the matching Rattle checkout (3237c149).
Export `RATTLE` for that checkout and `YARDSTICK` for the trusted
archive containing `corrected/images`. Use absolute paths. The check
executes the archive's programs. Set `JULIA` and `ANTT` if the
executables are outside PATH. To repeat the additional comparisons
also set `JULIA110` to 1.10.11.
From the repository root run

```sh
nice -n 19 sh docs/frontier/rfc02/subtype-rule/check.sh
```

The driver creates a fresh directory, rebuilds both draws, checks
the proofs without a cache and compares the ledgers byte for byte.
It runs at most two Julia processes together. It prints the directory
for inspection. Append `--warm` for development.
