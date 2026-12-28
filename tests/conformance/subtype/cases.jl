# Conformance cases for `<:` with type variables (#1240, task 20 of docs/design/parametric.md §5).
#
#     tools/shell/julia_probe.sh tests/conformance/subtype/cases.jl > tests/conformance/subtype/record.txt
#
# `regenerate.sh` runs this. Each case is a query `x <: y` with:
# - `julia`: what the reference Julia (`tools/reference_julia`) answers, `true`, `false` or `:overflow`. Running this
#   file checks it, and `record.txt` records it, so a new reference that answers otherwise shows as a diff;
# - `right`: the right answer, where it isn't Julia's (RFC 05's held-out queries, each with a `check` that
#   asks only queries the bug doesn't touch);
# - `verne`: what Verne answers today (README.md has the words), and `driver`: the line of
#   `types_driver` that poses it, if one can. This file checks that the line builds this very query;
#   `crates/verne/types/driver/src/tests.rt` pins what the driver answers.
#
# The gadget overflows Julia's stack, which a program can catch; it takes well under a second.

# Interpreted: compiled, a query that throws is reported as an internal error of the compiler too.
isdefined(Base.Experimental, Symbol("@compiler_options")) && @eval Base.Experimental.@compiler_options compile=min optimize=0 infer=false
isdefined(@__MODULE__, :bytes_of) || (bytes_of(t) = iszero(t) ? UInt8[] : UInt8.(reverse(digits(t, base = 256))))
include(joinpath(@__DIR__, "..", "..", "..", "tools", "julia", "difftest", "types.jl"))

struct Case
    id::String
    source::String
    x::Any
    y::Any
    julia::Any
    right::Union{Bool,Nothing}
    check::Any
    verne::Symbol
    driver::String
    why::String
end
const CASES = Case[]
const VERNE = (:agree, :gave_up, :fixed, :differ, :unposed)
function add(id, source, x, y, julia; right = nothing, check = nothing, verne, driver = "", why = "")
    verne in VERNE || error("$id: verne is one of $VERNE")
    (verne === :unposed) == isempty(driver) || error("$id: a case is posed exactly when it has a driver line")
    any(c -> c.id == id, CASES) && error("$id: two cases with one id")
    push!(CASES, Case(id, source, x, y, julia, right, check, verne, driver, why))
end

const F = Float64
const IS = Union{Int,String}
const LEFT_WHERE = "a `where` on the left: `sub_env` takes a closed left side (#1231)"
const NO_DECL = "Verne has no declaration of"

# ---- docs/design/parametric.md §1, the survey's probes (several are the 2018 paper's examples)

add("survey: invariance", "parametric.md §1", Vector{Int}, Vector{Integer}, false;
    verne = :unposed, why = "$NO_DECL `Array`")
add("survey: invariance, <:", "parametric.md §1", Vector{Int}, Vector{<:Integer}, true;
    verne = :unposed, why = "$NO_DECL `Array`")
add("survey: Vararg length", "parametric.md §1", Tuple{Matrix{Int},Int}, Tuple{Array{T,N},Vararg{Int,N}} where {T,N}, false;
    verne = :unposed, why = "$NO_DECL `Array`; a variable `Vararg` length (task 11)")
add("survey: ∃∀ across an invariant constructor", "parametric.md §1", Vector{Vector{T} where T}, Vector{Vector{S}} where S, false;
    verne = :unposed, why = "$NO_DECL `Array`; a `where` inside a parameter")
add("survey: ∃∀, a one-value bound", "parametric.md §1", Vector{Vector{T} where Int<:T<:Int}, Vector{Vector{S}} where S, true;
    verne = :unposed, why = "$NO_DECL `Array`; a `where` inside a parameter")
add("survey: diagonal", "parametric.md §1", Tuple{Int,String}, Tuple{T,T} where T, false;
    verne = :unposed, why = "$NO_DECL `String`; posed with `Float64` below")
add("survey: diagonal, Float64", "parametric.md §1, with Float64 for String", Tuple{Int,F}, Tuple{T,T} where T, false;
    verne = :gave_up, driver = "subenv 0100000222ff505022", why = "`sub_env` never says no yet")
add("survey: diagonal, an invariant occurrence", "parametric.md §1", Tuple{Integer,Vector{Integer}}, Tuple{T,Vector{T}} where T, true;
    verne = :unposed, why = "$NO_DECL `Array`; Verne's closed instances are `UnitRange{Int64}` only")
add("survey: an invariant occurrence, UnitRange", "parametric.md §1, with AbstractVector and UnitRange{Int64}",
    Tuple{Int,UnitRange{Int}}, Tuple{T,AbstractVector{T}} where T, true;
    verne = :agree, driver = "subenv 0100004222ff50506022")
add("survey: diagonal, a lower bound that isn't a leaf", "parametric.md §1", Tuple{Int,String}, Tuple{T,T} where T>:Integer, true;
    verne = :unposed, why = "$NO_DECL `String`; posed with `Float64` below")
add("survey: lower bound not a leaf, Float64", "parametric.md §1, with Float64 for String", Tuple{Int,F}, Tuple{T,T} where T>:Integer, true;
    verne = :gave_up, driver = "subenv 0102000222ff505022", why = "the driver needs a determined read and this lower bound can widen a covariant contribution")
add("survey: ∀ side split by a union bound", "parametric.md §1",
    Tuple{T,T} where T<:Union{Int,String}, Union{Tuple{Int,Int},Tuple{String,String}}, true;
    verne = :unposed, why = LEFT_WHERE)
add("survey: static parameter", "parametric.md §1, `k(x::T) where T<:Integer` at 1", Int, T where T<:Integer, true;
    verne = :agree, driver = "subenv 010100ff50")
add("survey: not transitive, first", "parametric.md §1", Tuple{Number,Number,Ref{Number}}, Tuple{T,T,Ref{T}} where T, true;
    verne = :unposed, why = "$NO_DECL `Ref`")
add("survey: not transitive, second", "parametric.md §1", Tuple{Number,Number,Ref{Number}}, Tuple{S,S,Ref{Q}} where Q where S, false;
    verne = :unposed, why = "$NO_DECL `Ref`")

# ---- RFC 05's evidence (docs/frontier/rfcs/05-stage-b-types.md on `rfc/05`, "What 1.14.0-rc1 does")

struct S{T<:Integer} end
add("rfc: declared bounds unused", "RFC 05, evidence", S{T} where T, S, false;
    verne = :unposed, why = "$LEFT_WHERE; a declared struct")
add("rfc: an empty type below Bottom", "RFC 05, evidence; OOPSLA 2018's unprovable judgments", Tuple{T} where String<:T<:Int, Union{}, false;
    verne = :unposed, why = LEFT_WHERE)
add("rfc: intransitive, a<:b", "RFC 05, evidence (the intransitive triple)", Tuple{T,S} where {T<:Int,S<:Int}, Tuple{Int,Int}, true;
    verne = :unposed, why = LEFT_WHERE)
add("rfc: intransitive, b<:c", "RFC 05, evidence (the intransitive triple)", Tuple{Int,Int}, Tuple{T,T} where T, true;
    verne = :agree, driver = "subenv 0100000022ff505022")
add("rfc: intransitive, a<:c", "RFC 05, evidence (the intransitive triple), and held out", Tuple{T,S} where {T<:Int,S<:Int}, Tuple{T,T} where T, false;
    right = true, check = (x, y) -> x <: Tuple{Int,Int} && Tuple{Int,Int} <: y, verne = :unposed, why = LEFT_WHERE)
add("rfc: diagonal depends on bounds", "RFC 05, evidence", Tuple{Number,Number}, Tuple{T,T} where T>:Number, true;
    verne = :unposed, why = "the driver's bounds are `<:Integer` and `>:Integer`; posed with `Integer` below")
add("rfc: diagonal depends on bounds, Integer", "RFC 05, evidence, with Integer for Number", Tuple{Integer,Integer}, Tuple{T,T} where T>:Integer, true;
    verne = :gave_up, driver = "subenv 0102060622ff505022", why = "the driver needs a determined read and this lower bound can widen a covariant contribution")
add("rfc: diagonal without the bound", "RFC 05, evidence", Tuple{Number,Number}, Tuple{T,T} where T, false;
    verne = :gave_up, driver = "subenv 01000a0a22ff505022", why = "`sub_env` never says no yet")
add("rfc: static parameter left unbound", "RFC 05, evidence, `g(x::Union{Int,T}) where T` at 1", Int, Union{Int,T} where T, true;
    verne = :gave_up, driver = "subenv 010000ff005012", why = "the Int arm leaves T undefined (#1485)")
add("rfc: identity, the same object", "RFC 05, evidence (#1141; two objects are held out below)", Ref{Ref{Ref{W}} where IS<:W<:IS}, Ref{Ref{S}} where S, true;
    verne = :unposed, why = "$NO_DECL `Ref`; a `where` inside a parameter")

# The PLDI 2024 gadget (Belyakova, Chung, Tate and Vitek, footnotes 6–7, with `P` for `Pair`; `Neg` is RFC
# 05's reconstruction). Julia overflows its stack; Verne must give up, never overflow or loop.
struct P{A,B} end
Neg(T) = Ref{>:T}
Kappa(T) = P{Y,<:Neg(Y)} where Y>:T
const Theta = P{Z,<:Neg(Kappa(Z))} where Z
add("pldi: the looping gadget", "PLDI 2024 via RFC 05, evidence", Kappa(Theta), Theta, :overflow;
    verne = :unposed, why = "$LEFT_WHERE; $NO_DECL `Ref`. It must be `GaveUp` once posed")

# ---- RFC 05's held-out queries (docs/frontier/reviews/05/heldout/cases.jl on `rfc/05`), each with its
# right answer and a check of it. Bug numbers are this repository's issues, or the reproducer's.

const U3 = Union{Int8,Int16,Int32}
const PAIRS = Union{Tuple{Union{Int8,Int16},Union{Int8,Int16},Union{Int8,Int16}},
                    Tuple{Union{Int16,Int32},Union{Int16,Int32},Union{Int16,Int32}},
                    Tuple{Union{Int8,Int32},Union{Int8,Int32},Union{Int8,Int32}}}
const V3 = (Int8(1), Int16(1), Int32(1))
const CLOSED = "no variables: Stage A's `is_subtype`, which ADR 0001 fixes here"
# A `sub` program starts with a spare `UnitRange{Int64}` (42): difftest.ts passes a program as a number,
# which would drop a leading `Int64` (00).
held(id, x, y, julia, right, check; kw...) = add("held out: $id", "RFC 05, held out", x, y, julia; right = right == julia ? nothing : right,
                                               check = right == julia ? nothing : check, kw...)

held("#540 three equal unions", Tuple{U3,U3,U3}, PAIRS, true, false, (x, y) -> V3 isa x && !(V3 isa y);
     verne = :unposed, why = "$CLOSED (case 0004); the driver's leaves have no `Int16` or `Int32`")
held("#540 the same as a Vararg", Tuple{Vararg{U3}},
     Union{Tuple{Vararg{Union{Int8,Int16}}},Tuple{Vararg{Union{Int16,Int32}}},Tuple{Vararg{Union{Int8,Int32}}}}, true, false,
     (x, y) -> V3 isa x && !(V3 isa y); verne = :unposed, why = "$CLOSED (case 0004); the driver's leaves have no `Int16` or `Int32`")
held("#579 Vararg split by length", Tuple{Vararg{Int}}, Union{Tuple{},Tuple{Int,Vararg{Int}}}, true, true,
     (x, y) -> Tuple{} <: y && Tuple{Int,Vararg{Int}} <: y; verne = :agree, driver = "sub 4200302000003112")
held("#579 with a wider tail", Tuple{Vararg{Int}}, Union{Tuple{},Tuple{Int,Vararg{Integer}}}, false, true,
     (x, y) -> Tuple{} <: y && Tuple{Int,Vararg{Int}} <: y; verne = :fixed, driver = "sub 4200302000063112", why = "$CLOSED (case 0005)")
held("#598 Type{Int} by its kinds, in a tuple", Tuple{Type{Int}}, Union{Tuple{DataType},Tuple{UnionAll}}, false, true,
     (x, y) -> Type{Int} <: Union{DataType,UnionAll} && Tuple{Union{DataType,UnionAll}} <: y;
     verne = :fixed, driver = "sub 420040210b210d2112", why = "$CLOSED (case 0006)")
held("#579 with a variable on the right", Tuple{Vararg{Int}}, Union{Tuple{},Tuple{T,Vararg{T}}} where T, true, true,
     (x, y) -> x == Union{Tuple{},Tuple{Int,Vararg{Int}}} && Tuple{} <: y && Tuple{Int,Vararg{Int}} <: y;
     verne = :gave_up, driver = "subenv 01000030ff2050503112", why = "`sub_env` gives up on a union with a variable (#1231)")
held("#579 with a where in the element", Tuple{Vararg{Vector}}, Union{Tuple{Vararg{String}},Tuple{AbstractVector,Vararg{AbstractVector}}}, false, true,
     (x, y) -> Tuple{} <: y && Tuple{Vector,Vararg{Vector}} <: y; verne = :unposed, why = "$NO_DECL `Array` or `String`")
held("#598 with a variable on the right", Tuple{Type{Int}}, Union{Tuple{DataType},Tuple{UnionAll},Tuple{Ref{T}}} where T, false, true,
     (x, y) -> Type{Int} <: Union{DataType,UnionAll} && Tuple{Union{DataType,UnionAll}} <: y;
     verne = :unposed, why = "$NO_DECL `Ref`; a union with a variable in the body")
const A915 = Tuple{Ref{W} where W>:Real, Int}
for U in (Union{Int,Float64}, Union{Int,String})
    held("#915 S<:$U", A915, Tuple{Ref{W} where W>:S, S} where S<:U, U === Union{Int,Float64}, true,
         (x, y) -> Int <: U && x <: Tuple{Ref{W} where W>:Int, Int}; verne = :unposed, why = "$NO_DECL `Ref`; a `where` inside a parameter")
end
held("#915 no solution (control)", A915, Tuple{Ref{W} where W>:S, S} where S<:Union{Float64,String}, false, false, nothing;
     verne = :unposed, why = "$NO_DECL `Ref`; a `where` inside a parameter")
held("#926 S<:T, T settled later", Tuple{String,Ref{F}}, Tuple{S,Ref{T}} where {S,S<:T<:F}, true, false,
     (x, y) -> !(String <: F); verne = :unposed, why = "$NO_DECL `String` and `Ref`")
held("#926 the same, variables swapped", Tuple{String,Ref{F}}, Tuple{S,Ref{T}} where {T<:F,S<:T}, false, false,
     (x, y) -> !(String <: F); verne = :unposed, why = "$NO_DECL `String` and `Ref`")
held("#926 bounds nothing satisfies", Tuple{Char,Int,Int}, Tuple{S2,S1,S1} where {S1<:Int,F<:S2<:Union{Char,S1}}, true, false,
     (x, y) -> !(F <: Union{Char,Int}); verne = :unposed, why = "$NO_DECL `Char`; bounds that mention variables")
held("#926 new in 1.14", Tuple{String,Ref{Ref{W} where W>:F}}, Tuple{S,Ref{Ref{W} where W>:T}} where {S,S<:T<:F}, true, false,
     (x, y) -> !(String <: F); verne = :unposed, why = "$NO_DECL `String` and `Ref`")
const ALIAS = Ref{Ref{Ref{W}} where Union{Int,String}<:W<:Union{Int,String}}
held("#1141 one value, two bound objects", ALIAS, Ref{Ref{S}} where S, false, true,
     (x, y) -> x == Ref{Ref{Ref{IS}}} && Ref{Ref{Ref{IS}}} <: y; verne = :unposed, why = "$NO_DECL `Ref`")
held("#1141 the same with Int (control)", Ref{Ref{Ref{W}} where Int<:W<:Int}, Ref{Ref{S}} where S, true, true, nothing;
     verne = :unposed, why = "$NO_DECL `Ref`")
let x = Tuple{Union{Int,String},Real}, U1 = Union{Int,String}
    s1, s2 = TypeVar(:S, U1, Real), TypeVar(:S, x.parameters[1], Real)
    held("#1141 empty bounds, another object", x, UnionAll(s1, Tuple{s1,s1}), false, false, nothing;
         verne = :unposed, why = "$NO_DECL `String`; bounds by object")
    held("#1141 empty bounds, the same object", x, UnionAll(s2, Tuple{s2,s2}), true, false, (x, y) -> !(String <: Real);
         verne = :unposed, why = "$NO_DECL `String`; bounds by object")
end
held("JuliaLang/julia#62464 T = Union{Nothing,Vector}", Tuple{Type{Union{Nothing,Vector}},Nothing}, Tuple{Type{Union{T,Nothing}},T} where T, false, true,
     (x, y) -> x <: Tuple{Type{Union{Nothing,Vector}},Union{Nothing,Vector}}; verne = :unposed, why = "$NO_DECL `Array`; posed with `Int` below")
held("JuliaLang/julia#62464 with Int for Vector", Tuple{Type{Union{Nothing,Int}},Nothing}, Tuple{Type{Union{T,Nothing}},T} where T, true, true, nothing;
     verne = :gave_up, driver = "subenv 0100040012400422ff500412405022", why = "Julia is right here; `sub_env` gives up on `Type{}` with a variable (#1231)")
const V = Union{Int,String}
struct D2{A,B} end; struct E1 end; struct E2 end; struct Z1{A} end; struct Q1{A<:Integer} end
held("#540 two alternatives, two elements", Tuple{V,V}, Union{Tuple{V,Int},Tuple{String,V}}, true, false,
     (x, y) -> (1, "a") isa x && !((1, "a") isa y); verne = :unposed, why = "$CLOSED (case 0004); $NO_DECL `String`, posed with `Float64` below")
held("#540 two alternatives, Float64", Tuple{Union{Int,F},Union{Int,F}}, Union{Tuple{Union{Int,F},Int},Tuple{F,Union{Int,F}}}, true, false,
     (x, y) -> (1, 1.0) isa x && !((1, 1.0) isa y); verne = :fixed, driver = "sub 42000212000212220002120022020002122212", why = "$CLOSED (case 0004)")
held("#540 two variables for three members", Tuple{Vararg{Union{Int,String,F}}}, Tuple{Vararg{Union{T,S}}} where {T,S}, true, false,
     (x, y) -> (1, "a", 2.0) isa x && !((1, "a", 2.0) isa y); verne = :unposed, why = "$NO_DECL `String`; a union with variables in the body")
held("#540 two variables for Integer", Tuple{Vararg{Integer}}, Tuple{Vararg{Union{T,S}}} where {T,S}, true, false,
     (x, y) -> (Int8(1), Int16(1), Int32(1)) isa x && !((Int8(1), Int16(1), Int32(1)) isa y);
     verne = :gave_up, driver = "subenv 0200000630ff50511230", why = "`sub_env` gives up on a union with a variable (#1231)")
held("#540 a variable in one alternative", Tuple{V,V}, Union{Tuple{V,String},Tuple{Int,T} where T}, true, false,
     (x, y) -> ("a", 1) isa x && !(("a", 1) isa y); verne = :unposed, why = "$NO_DECL `String`; a `where` inside a union")
held("#540 the same cause, a wrong no", Tuple{Union{Char,String},V}, Union{Tuple{Union{Char,String},Union{F,Int}},Tuple{T,String} where T}, false, true,
     (x, y) -> all(p -> p <: y, (Tuple{Char,Int}, Tuple{String,Int}, Tuple{Char,String}, Tuple{String,String}));
     verne = :unposed, why = "$NO_DECL `Char` or `String`; a `where` inside a union")
let c = Tuple{Tuple{Base.RefValue{Number},Int,Float64}}
    held("#1137 diagonal check against a variable out of scope", Tuple{(Tuple{Ref{T},T,T} where T<:Number)},
         Tuple{Tuple{Ref,S,S}} where S, true, false, (x, y) -> c <: x && !(c <: y); verne = :unposed, why = "$NO_DECL `Ref`; $LEFT_WHERE")
end
let c = Tuple{Tuple{Int},Tuple{}}
    held("#1138 N+1 taken for N", Tuple{Tuple{Int,Vararg{Int,N}},Tuple{Vararg{Int,N}}} where N,
         Tuple{Tuple{Vararg{Int,M}},Tuple{Vararg{Int,M}}} where M, true, false, (x, y) -> c <: x && !(c <: y);
         verne = :unposed, why = "a variable `Vararg` length (task 11); $LEFT_WHERE")
end
let c = Tuple{Tuple{Int},Val{Any}}
    held("#1139 Any taken for a length", Tuple{Tuple{Vararg{Int}},Val{Any}}, Tuple{Tuple{Vararg{Int,N}},Val{N}} where N, true, false,
         (x, y) -> c <: x && !(c <: y); verne = :unposed, why = "$NO_DECL `Val`; a variable `Vararg` length (task 11)")
end
let v = (Vector{Int}, Vector{S} where Int<:S<:Int)
    held("#1140 Type{X} taken for concrete", Tuple{Type{Vector{Int}},Type{Vector{Int}}}, Tuple{T,T} where T, true, false,
         (x, y) -> v[1] isa Type{Vector{Int}} && v[2] isa Type{Vector{Int}} && !(Tuple{map(typeof, v)...} <: y);
         verne = :unposed, why = "$NO_DECL `Array`; posed with `UnitRange{Int64}` below")
end
let v = (UnitRange{Int}, UnitRange{S} where Int<:S<:Int)
    held("#1140 Type{X} taken for concrete, UnitRange", Tuple{Type{UnitRange{Int}},Type{UnitRange{Int}}}, Tuple{T,T} where T, true, false,
         (x, y) -> v[1] isa Type{UnitRange{Int}} && v[2] isa Type{UnitRange{Int}} && !(Tuple{map(typeof, v)...} <: y);
         verne = :agree, driver = "subenv 01004240424022ff505022", why = "Julia's answer, which parametric.md §3 copies (#1140)")
end
held("#1143 R above all four members", Ref{Union{D2{Int,Int},E1,E2,Z1{String}}},
     Ref{R} where {T,S,R<:Union{D2{T,Int},D2{Int,S},E1,E2,Z1{T}}}, false, true,
     (x, y) -> x <: (Ref{R} where R<:Union{D2{String,Int},D2{Int,Int},E1,E2,Z1{String}}); verne = :unposed, why = "declared structs; bounds that mention variables")
let xi(T) = Tuple{Ref{T},Ref{Tuple{T,T}}}, yi(R) = Tuple{Ref{R},Ref{Union{Tuple{S,S} where S<:R,Tuple{S,P} where {S<:R,P<:R}}}}
    held("#1145 right choices dropped", Tuple{Ref{T},Ref{Tuple{T,T}}} where T,
         Tuple{Ref{R},Ref{Union{Tuple{S,S} where S<:R,Tuple{S,P} where {S<:R,P<:R}}}} where R, false, true,
         (x, y) -> all(T -> xi(T) <: yi(T), (Int, Real, Any, V, Ref)); verne = :unposed, why = "$NO_DECL `Ref`; $LEFT_WHERE")
end
let xi(T) = Ref{Tuple{Tuple{T,T},Ref{T},Integer}}, yi(R) = Ref{Union{Tuple{(Tuple{S,S} where S<:R),Ref{R},Int},Tuple{Tuple{R,R},Ref{R},Integer}}}
    held("#1144 a failed branch's flag stays", Ref{Tuple{Tuple{T,T},Ref{T},Integer}} where T,
         Ref{Union{Tuple{(Tuple{S,S} where S<:R),Ref{R},Int},Tuple{Tuple{R,R},Ref{R},Integer}}} where R, false, true,
         (x, y) -> all(T -> xi(T) <: yi(T), (Int, Number, V, Any, Ref)); verne = :unposed, why = "$NO_DECL `Ref`; $LEFT_WHERE")
end
held("#1147 a union of 33 against Type{Int}", Type{Int}, Union{(Val{i} for i in 1:31)...,DataType,UnionAll}, false, true,
     (x, y) -> Type{Int} <: Union{DataType,UnionAll} && Union{DataType,UnionAll} <: y; verne = :unposed, why = "$NO_DECL `Val`")
let a = Tuple{Vector{T}} where T<:AbstractFloat, b = Tuple{Vector{T} where T<:AbstractFloat}
    held("#1142 S = Vector{<:AbstractFloat}", Ref{a}, Ref{Tuple{S}} where S, false, true,
         (x, y) -> a == b && b === Tuple{Vector{T} where T<:AbstractFloat}; verne = :unposed, why = "$NO_DECL `Ref` or `Array`")
end
held("#1146 T<:Union{Int,String} declared inside S", Tuple{T,T,Ref{S}} where {T<:V,S},
     Union{Tuple{Int,Int,Ref},Tuple{String,String,Ref}}, false, true,
     (x, y) -> all(T -> (Tuple{T,T,Ref{S}} where S) <: y, (Int, String)); verne = :unposed, why = "$NO_DECL `Ref`; $LEFT_WHERE")
held("diagonal: Ref{T}, T<:Int, has two values", Ref{T} where T<:Int, Union{Ref{Int},Ref{Union{}}}, false, true,
     (x, y) -> Ref{Int} <: y && Ref{Union{}} <: y; verne = :unposed, why = "the survey's finite range again, which RFC 05 copies")
held("#1148 a type that can't be made", Tuple{(Tuple{Q1{T}} where String<:T<:String)}, Tuple{Tuple{S}} where S, true, true, nothing;
     verne = :unposed, why = "a declared struct with a bound; a `where` inside a parameter")

# ---- Checking, and the record

# On a task of its own, so that an overflow ends that task's stack alone.
function answer(x, y)
    t = Task(() -> x <: y)
    schedule(t)
    try
        fetch(t)
    catch err
        err isa TaskFailedException && t.result isa StackOverflowError ? :overflow : :throws
    end
end
word(b) = b === true ? "yes" : b === false ? "no" : string(b)

# The query a driver line poses, by types.jl's own reading of it.
function posed(line)
    op, hex = split(line)
    bs = hex2bytes(hex)
    if op == "sub"
        st = stack_from(bs)
        return (st[end-1], st[end])
    end
    op == "subenv" || error("no reading of $op")
    q = subenv_query(bs)
    q isa Tuple || error("$line doesn't read: $q")
    (q[1], q[2])
end

function run()
    bad = 0
    for c in CASES
        got = answer(c.x, c.y)
        if got !== c.julia
            println(stderr, "error: $(c.id): Julia $(VERSION) answers $(word(got)), recorded $(word(c.julia))")
            bad += 1
        end
        if c.check !== nothing && !c.check(c.x, c.y)
            println(stderr, "error: $(c.id): the check of the right answer fails")
            bad += 1
        end
        if !isempty(c.driver)
            a, b = posed(c.driver)
            if !(a == c.x && b == c.y)
                println(stderr, "error: $(c.id): `$(c.driver)` poses $a <: $b")
                bad += 1
            end
        end
        right = c.right === nothing ? "" : " right=$(word(c.right))"
        println(c.id, ": julia=", word(got), right, " verne=", c.verne, isempty(c.driver) ? "" : " ($(c.driver))")
    end
    counts = [string(count(c -> c.verne === v, CASES), " ", v) for v in VERNE]
    println(length(CASES), " cases: ", join(counts, ", "))
    bad == 0 || (println(stderr, bad, " problems"); exit(1))
end

abspath(PROGRAM_FILE) == @__FILE__() && run()
