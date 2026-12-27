# Next issues

## A local name in a type annotation changes a keyword call

```julia
f(x::(let U=Int; U end)=1; k::T) where T = k
g(x::(let T=Int; T end)=1; k::T) where T = k
f(k=1)
g(k=1)
```

Both annotations evaluate to Int. The local variable dies inside the
annotation. Yet JuliaLowering gives 1 for the first call and an undefined
T for the second. The old lowerer rejects the second definition.
See `docs/frontier/rfc02/round-1227/julia-repairs/annotation.jl`. The repairs to defaults leave this case open.

The wrappers still pick static parameters by searching the syntax of
argument types. First, give each use in an annotation the identity of its
binding before choosing the wrapper parameters. Follow the bounds of
parameters that survive. Finish when both calls give 1 in both lowerers,
a real reference in place of the local still binds T, and moving the local
into a lambda or comprehension makes no difference.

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
