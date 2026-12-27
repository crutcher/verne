# Next issues

## A local type name inside a bound changes keyword dispatch

```julia
f(x::S; k::T) where {T, S<:(Vector{U} where U)} = k
g(x::S; k::T) where {T, S<:(Vector{T} where T)} = k
f([1]; k=2)
g([1]; k=2)
```

Both bounds accept any Vector. On the patched JuliaLowering, the
first call gives 2. The second raises an undefined T. The local T
belongs only to the inner `where`. See `docs/frontier/rfc02/round-1227/julia-repairs/bounds.jl`.

The fix for a local in an argument annotation now asks the scope
resolver which T a reference uses. The transitive search still scans
the spelling of names in bounds. Start by sharing the resolved
dependencies of each bound between the body and its wrappers. Avoid
expanding the bound a second time, which can create extra methods.
Finish when both calls return 2 without warnings, with a control
`S<:AbstractVector{T}` that still enforces the real dependency.

For a second control, replace the local with `only([T for T in (Int,)])`
in an argument annotation. The default lowerer handles this. Legacy
flisp still treats that T as an outer use. The same goes for a lambda
and a generator. See `docs/frontier/rfc02/round-1227/julia-repairs/annotation_forms.jl`. Check the iterator
source separately. In `only(T for T in (T,))`, the final T is a real
outer reference.

## Check when an overflowing partial result can still lead to an exact answer

```julia
lcm(Int8[12, 11, 0])
gcd(Int8[0, -128, 1])
lcm(Int16(1), Int8(126), Int8(127))
```

Stock rc2 throws for all three. The local branch returns 0, 1 and
16002. With narrow integers the first two partial results do not fit.
In the third example the entire call has a wider result type.

The checks cover the direct primitive integer calls and dense vectors.
A user can also spell these operations with `reduce`, an iterator,
a view, or a vector with abstract element type. Decide which of those
forms promise a single exact result and which promise a sequence of
checked binary calls. First replay the same triples through each form
and compare exception types as well as values. Finish with a documented
boundary and a regression test on each side. Stop expanding the repair
where the contract explicitly requires the intermediate exception.

## Valid UTF-8 fails at the last machine index

In a stock rc2 checkout, run Julia with `--check-bounds=yes`.

```julia
include("test/testhelpers/OffsetArrays.jl")
using .OffsetArrays
v = OffsetVector(UInt8[0x61, 0xce, 0xb2], typemax(Int) - 3)
isvalid(String, v)
```

The three bytes encode two characters. The last index fits in Int. The
end of a 256-byte chunk wraps and Julia reports a bounds error. This is
separate from using a UInt range for a view. The local patch clips the
chunk and stops before advancing past the last byte.

Start with the two cases in `test/offsetarray.jl`. Add a small set of
offsets near both limits to other chunked byte scans. Finish when each
scan agrees with its one-byte loop for valid, truncated and malformed
sequences on both sides of a chunk boundary.

## Find calls that break a compiler promise only after specialization

The new reflection test can see a property call behind an `isa` guard.
A receiver inferred as Any is still undecided. For example, the original
`_fieldnames` reads a type's name, but the method signature alone does
not establish that it receives a type. A failure under ordinary compilation
can also disappear when the optimizer trusts an effects annotation.

Start with the possible calls printed by `docs/frontier/rfc02/round-1227/julia-repairs/fields.jl`. Record
concrete argument tuples reached by the reflection and display tests.
Repeat the scan on those tuples, saving one input for each new definite
call. Finish when the tool recovers the original `_fieldnames` case
without flagging package names in the loader, and lists the calls it
still cannot classify. If new tuples never settle another call, keep the
cheaper signature scan.

## Measure which optional calls would change before adopting a dispatch rule

```julia
f(x::Int=nothing, y=1) = :body
f(::Nothing, y) = :fallback
f()
```

Stock rc2 reaches the two-argument fallback. Supplying one default at
a time stops at `f(nothing)`, which has no method. The old manual and
a quoted-key test in `test/syntax.jl` both relied on filling independent
defaults together. We have examples of both outcomes and no count of
programs that rely on them.

Start by recording omitted-argument calls in Julia's own tests. Replay
the same test inputs in fresh processes on each build. Count changed
results, errors and skipped evaluations separately. Record the first
different call, since one early mismatch can cause many later failures.
Finish with a decision on intermediate calls and a regression test for
each class of difference, including a default that binds a type through
another parameter's bound.
