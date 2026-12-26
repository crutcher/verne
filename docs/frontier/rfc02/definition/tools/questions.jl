# Asks rc1 questions about types, and writes them with its answers as a module, for a checker to compare its own.
#
#     JULIA="julia -O1 --startup-file=no --threads=1,0"      # 1.14.0-rc1, and no other version
#     $JULIA tools/questions.jl 300 1 src/Questions.antt      # 300 to a list, drawn with the seed 1
#
#   subtypes : List (Ty × Ty × Bool)      is the first a subtype of the second?
#   specific : List (Ty × Ty × Bool)      is the first signature more specific than the second? Both are of one function, and they overlap
#   choices : List (List Ty × Choice)     which method runs for a function and arguments of these types, and with which static parameters?
#   fitted : List (List Ty × Ty × Option (List (Option Val)))      does a call with these types fit a signature made from two variables, and what
#                                                                 are they then? `none` in the list: rc1 leaves that one undefined
#
# `defs` declares all types that occur, without their fields. Its events are the methods of the functions in `choices`, without their code.
#
# In here a type is mostly a value, so no closure may hold one: Julia would compile that closure anew for each type.
module Questions

import Random
include("export.jl")
using .Export: app, val, ty, text, home, whole

# ---- What to ask about: the functions and constructors of Base and Core with 2 to 60 methods

"Everything that can be called, by the names in these modules and in all modules inside them."
function callables()
    modules, found, seen = Module[Core, Base], Any[], Base.IdSet{Any}()
    for m in modules, n in names(m; all = true)
        isdefinedglobal(m, n) || continue
        x = getglobal(m, n)
        x isa Module && parentmodule(x) === m && !(x in modules) && push!(modules, x)
        x isa Union{Function,DataType,UnionAll} && !(x isa Core.Builtin) && !(x in seen) && (push!(seen, x); push!(found, x))
    end
    found
end
const SIGNATURES = [(f, [m.sig for m in ms]) for (f, ms) in ((f, methods(f)) for f in callables()) if 2 <= length(ms) <= 60]

"The types that a signature has for its arguments, each under its variables."
function pieces(@nospecialize(sig))
    found = Any[]
    for p in Base.unwrap_unionall(sig).parameters[2:end]
        push!(found, Base.rewrap_unionall(p isa Core.TypeofVararg ? p.T : p, sig))
    end
    found
end
closed(@nospecialize(T)) = T isa Type && isempty(Export.open_vars(T))

const LEAVES = Any[Int64, Int32, Int8, UInt8, UInt32, UInt64, Int128, Bool, Float64, Float32, Float16, BigInt, BigFloat, Char, String, SubString{String}, Symbol,
    Nothing, Missing, Vector{Int64}, Vector{Any}, Vector{UInt8}, Vector{Vector{Int64}}, Matrix{Float64}, Array{Bool,3}, BitVector, Memory{UInt8},
    Memory{Any}, MemoryRef{Int64}, UnitRange{Int64}, StepRange{Int64,Int64}, Base.OneTo{Int64}, Tuple{}, Tuple{Int64}, Tuple{Int64,String},
    Tuple{Int64,Int64}, NTuple{3,Float64}, Tuple{Symbol,Vector{Int64}}, Pair{Symbol,Int64}, Pair{Int64,Int64}, Dict{String,Int64}, Set{Int64},
    @NamedTuple{a::Int64}, @NamedTuple{}, typeof(+), typeof(identity), Base.RefValue{Int64}, IOBuffer, Rational{Int64}, Complex{Float64}, Ptr{UInt8},
    Ptr{Nothing}, CartesianIndex{2}, CartesianIndices{2,NTuple{2,Base.OneTo{Int64}}}, Colon, Module, Method, Expr, Task, GlobalRef, Core.SSAValue,
    ErrorException, Base.Generator{UnitRange{Int64},typeof(identity)}, SubArray{Int64,1,Vector{Int64},Tuple{UnitRange{Int64}},true},
    (Core.Typeof(T) for T in (Int64, Float64, String, Any, Integer, Vector, Vector{Int64}, Array, Tuple, Tuple{Int64}, Union{}, Union{Int64,String}, Type))...]

"All types that stand in a signature for one argument, and some more."
const PIECES = let found = Any[], seen = Set{Any}()
    for T in [LEAVES; reduce(vcat, [pieces(s) for (_, sigs) in SIGNATURES for s in sigs])]
        closed(T) && !(T in seen) && (push!(seen, T); push!(found, T))
    end
    found
end
const CONCRETE = filter(isconcretetype, PIECES)

# ---- Drawing

const RNG = Random.Xoshiro(0)
draw(xs) = rand(RNG, xs)
chance(p) = rand(RNG) < p

"Those of `xs` that lie between these two types."
function between(xs, @nospecialize(low), @nospecialize(high))
    found = Any[]
    for x in xs
        low <: x && x <: high && push!(found, x)
    end
    found
end

"T with some type in place of each variable around it, or `nothing` if none was found."
function filled(@nospecialize(T))
    while T isa UnionAll
        v, name = T.var, String(T.var.name)
        fits = name in ("N", "M", "L", "n") ? Any[0, 1, 2, 3] : name in ("names", "an", "bn") ? Any[(), (:a,), (:b, :a)] : between(LEAVES, v.lb, v.ub)
        T = try
            T{isempty(fits) ? v.ub : draw(fits)}
        catch
            return nothing
        end
    end
    T
end

"A type that a value can have, or by which a call looks up a type; one that `T` fits. `nothing` if none was found."
function concrete(@nospecialize(T))
    T = filled(T)
    T isa Type || return nothing
    T isa Core.TypeEq && return Core.Typeof(T.T)
    isconcretetype(T) && !(T <: Type) && return T
    fits = between(chance(0.8) ? LEAVES : CONCRETE, Union{}, T)
    isempty(fits) ? nothing : draw(fits)
end

"The types of a call that fits this signature, the function's first. `nothing` if none was found."
function call(@nospecialize(sig))
    sig = filled(sig)
    sig isa DataType || return nothing
    types = Any[]
    for p in sig.parameters
        n = p isa Core.TypeofVararg ? (isdefined(p, :N) && p.N isa Int ? p.N : draw(0:3)) : 1
        for _ in 1:n
            T = concrete(p isa Core.TypeofVararg ? p.T : p)
            T === nothing && return nothing
            push!(types, T)
        end
    end
    types
end

two_of(sigs) = (draw(sigs), draw(sigs))
some_sigs() = last(draw(SIGNATURES))

# ---- 1. Subtypes

"Forms with variables, tuples and unions, each made from two other types and a number."
const FORMS = Any[(A, B, n) -> NTuple{n,A}, (A, B, n) -> Tuple{Vararg{A}}, (A, B, n) -> NTuple{N,A} where N, (A, B, n) -> Tuple{A,Vararg{B}}, (A, B, n) -> Tuple{A,B},
    (A, B, n) -> Tuple{A,A}, (A, B, n) -> Tuple{A,B,B}, (A, B, n) -> Tuple{T,T} where T, (A, B, n) -> Tuple{T,T} where T<:A, (A, B, n) -> Tuple{T,Vararg{T}} where T,
    (A, B, n) -> Tuple{Vararg{T}} where T, (A, B, n) -> Tuple{Vararg{T}} where T<:A, (A, B, n) -> NTuple{N,T} where {N,T}, (A, B, n) -> NTuple{2,T} where T,
    (A, B, n) -> Tuple{Vector{T},T} where T, (A, B, n) -> Tuple{T,Vector{T}} where T<:A, (A, B, n) -> Tuple{T,S} where {T,S<:T},
    (A, B, n) -> Tuple{NTuple{N,A},NTuple{N,B}} where N, (A, B, n) -> Tuple{Array{T,N},Vararg{Int64,N}} where {T,N}, (A, B, n) -> Tuple{Vector{A},A},
    (A, B, n) -> Tuple{A,Vector{B}}, (A, B, n) -> Union{A,B}, (A, B, n) -> Union{A,Nothing}, (A, B, n) -> Union{Vector{A},B}, (A, B, n) -> Tuple{Union{A,B}},
    (A, B, n) -> Tuple{Union{A,B},Union{A,B}}, (A, B, n) -> Tuple{T,Union{T,B}} where T, (A, B, n) -> Type{A}, (A, B, n) -> Core.Typeof(A), (A, B, n) -> Type{T} where T<:A,
    (A, B, n) -> Type{Union{A,B}}, (A, B, n) -> Type{Vector{T}} where T, (A, B, n) -> Tuple{Type{T},T} where T, (A, B, n) -> Tuple{Core.Typeof(A),A},
    (A, B, n) -> Tuple{Type{A},Any}, (A, B, n) -> Vector{A}, (A, B, n) -> Vector{T} where T<:A, (A, B, n) -> Vector{Vector{T}} where T, (A, B, n) -> Vector{Vector{T} where T},
    (A, B, n) -> Vector{<:Union{A,B}}, (A, B, n) -> Vector{Union{A,B}}, (A, B, n) -> AbstractArray{A}, (A, B, n) -> Pair{A,B}, (A, B, n) -> Pair{T,T} where T,
    (A, B, n) -> Pair{<:A,<:B}, (A, B, n) -> Pair{T,S} where {T,S<:T}, (A, B, n) -> Ref{A}, (A, B, n) -> Dict{A}, (A, B, n) -> Dict{<:Any,B}]
formed(@nospecialize(A), @nospecialize(B)) = draw(FORMS)(A, B, draw(0:3))
small() = chance(0.7) ? draw(LEAVES) : draw(Any[Any, Integer, Real, Number, Signed, AbstractFloat, AbstractString, AbstractVector, AbstractArray, Type, DataType, Function, Tuple])

above(@nospecialize(T)) = Base.unwrap_unionall(T) isa DataType ? supertype(T) : nothing

"A tuple whose members are made from two variables, of which one may bound the other. This is where a variable may have to be one concrete type."
function braided()
    T = TypeVar(:T, chance(0.9) ? Union{} : draw(Any[Int64, Integer]), draw(Any[Any, Any, Any, Integer, Int64, Union{Int64,Nothing}, Vector, Vector{Int64}]))
    S = TypeVar(:S, Union{}, chance(0.6) ? T : draw(Any[Any, Integer, Vector{T}, Union{T,Task}]))
    parts = Any[T, T, T, S, S, Int64, Integer, Any, Union{Int64,T}, Union{Task,T}, Union{Task,S}, Union{T,S}, Vector{T}, Vector{S}, Vector{Int64}, Union{Vector{T},T},
        Tuple{T}, Tuple{T,S}, Type{T}, Ref{S}]
    members = Any[draw(parts) for _ in 1:draw(1:3)]
    chance(0.2) && push!(members, chance(0.7) ? Vararg{draw(parts)} : Vararg{draw(parts),2})
    UnionAll(T, UnionAll(S, Tuple{members...}))
end

"The same with types that stand inside others, where one from inside mustn't decide one from outside."
function nested()
    T = TypeVar(:T, Union{}, draw(Any[Any, Any, Integer, Vector]))
    N = TypeVar(:N)
    some(X, F) = (P = TypeVar(:P, X); UnionAll(P, F{P}))
    inner = Any[Vector{T}, Vector, Vector{Int64}, Array{T}, Array, Array{Int64}, Array{Int64,N}, Array{T,N}, AbstractArray{T,N}, AbstractVector{T}, Tuple{T}, Tuple{Integer}, Tuple{S} where S,
        Tuple{Vararg{T}}, NTuple{2,T}, NTuple{N,Int64}, T, Union{T,Int64}, Union{T,Nothing}, Union{T,Int64,Nothing}, Union{Vector{T},Nothing}, Union{Int64,Nothing}, Union{Vector{Int64},Nothing},
        Any, Real, Nothing, Int64, Pair{T,T}, Pair{S,S} where S, Pair{S,Int64} where S, Pair, Vector{<:Vector}, Vector{Vector}]
    around = Any[X -> Type{X}, X -> Vector{X}, X -> Ref{X}, X -> some(X, Type), X -> some(X, Vector), X -> some(X, Ref), X -> Tuple{X}, X -> X]
    members = Any[draw(around)(draw(inner)) for _ in 1:draw(Any[1, 1, 2])]
    chance(0.15) && push!(members, T)
    UnionAll(T, UnionAll(N, Tuple{members...}))
end

"The same with counts: `Vararg{T,N}` and `NTuple{N,T}` beside arrays and values that share the N."
function counted()
    T = TypeVar(:T, Union{}, draw(Any[Any, Any, Integer, Real]))
    N = TypeVar(:N)
    parts = Any[NTuple{N,T}, NTuple{N,T}, NTuple{N,Int64}, NTuple{2,T}, Tuple{T,Vararg{T}}, Tuple{T,Vararg{T,N}}, Tuple{Vararg{T}}, Array{T,N}, Array{Int64,N}, AbstractArray{T,N}, Array{T}, Vector{T}, Val{N}, Val{2},
        Int64, T, Vector{NTuple{N,T}}, Ref{NTuple{N,Int64}}, Tuple{Int64,Int64}, Tuple{Int64,UInt8}, Tuple{}, Tuple{Vararg{Int64}}, Matrix{Int64}, Any]
    members = Any[draw(parts) for _ in 1:draw(Any[1, 1, 2])]
    chance(0.6) && push!(members, draw(Any[Vararg{T,N}, Vararg{T,N}, Vararg{Int64,N}, Vararg{T}, Vararg{Int64}, Vararg{Any,N}, Vararg{T,2}, Vararg{NTuple{N,T}}]))
    UnionAll(T, UnionAll(N, Tuple{members...}))
end

const PLAIN = Any[Int64, Int64, Nothing, Bool, Symbol, Integer, Real, Any, Vector, Array{Int64}, Function]
"A type grown at random over these variables. `nothing` if Julia refuses it."
function grown(vars, depth)
    more() = grown(vars, depth - 1)
    k = depth == 0 ? rand(RNG, 1:2) : rand(RNG, 1:14)
    k == 1 && return draw(vars)
    k == 2 && return draw(PLAIN)
    k == 3 && return Vector{more()}
    k == 4 && return AbstractVector{more()}
    k == 5 && return Array{more(),draw(Any[1, 2])}
    k == 6 && return Tuple{more()}
    k == 7 && return Tuple{more(),more()}
    k == 8 && return Tuple{more(),Vararg{more()}}
    k <= 10 && return Union{more(),more()}
    k == 11 && return Ref{more()}
    k == 12 && return Pair{more(),more()}
    k == 13 && return Type{more()}
    P = chance(0.7) ? TypeVar(:P, more()) : TypeVar(:P, more(), Any)
    UnionAll(P, draw(Any[X -> Vector{X}, X -> Type{X}, X -> Ref{X}, X -> Pair{X,X}, X -> Tuple{X}, X -> Tuple{X,X}])(P))
end
function scattered(vars, depth)
    members = Any[grown(vars, draw(0:depth)) for _ in 1:draw(Any[1, 2, 2])]
    chance(0.2) && push!(members, Vararg{grown(vars, draw(0:1))})
    Tuple{members...}
end
two_variables(depth) = (T = TypeVar(:T, chance(0.5) ? Any : grown(Any[Int64, Any], depth)); (T, TypeVar(:S, chance(0.5) ? Any : grown(Any[T], depth))))
"The type with some of its parts replaced by a variable, by a larger type or by a union."
function loosened(@nospecialize(t), vars)
    t isa Type || return t
    chance(0.12) && return draw(vars)
    chance(0.08) && return Union{loosened(t, vars),grown(vars, 0)}
    t isa Union && return Union{loosened(t.a, vars),loosened(t.b, vars)}
    t isa DataType && !isempty(t.parameters) && !(t <: Type) || return t
    u = t.name.wrapper{Any[loosened(p, vars) for p in t.parameters]...}
    chance(0.1) && u isa DataType && t.name !== Tuple.name ? supertype(u) : u
end
"Two types that Julia accepts, the second often made from the first."
function grown_pair()
    for _ in 1:100
        pair = try
            T, S = two_variables(1); a = scattered(Any[T, S, T, S], 2)
            U, V = two_variables(1)
            b = chance(0.25) ? scattered(Any[U, V, U, V], 2) : (l = loosened(Base.rename_unionall(UnionAll(S, a)).body, Any[U, V, U, V]); l isa DataType ? l : continue)
            UnionAll(T, UnionAll(S, a)), UnionAll(U, UnionAll(V, b))
        catch e
            e isa InterruptException && rethrow(); nothing
        end
        pair === nothing && continue
        any(Base.has_free_typevars, pair) && continue
        return pair
    end
    nothing
end
grown_one() = (p = grown_pair(); p === nothing ? Tuple{Any} : draw(collect(p)))
const MAKERS = Dict("two tuples with variables" => braided, "two tuples with types inside types" => nested, "two tuples with counts" => counted, "two tuples grown at random" => grown_one)
"One of these, or the one that ONLY asks for."
some_tuple() = get(() -> draw(collect(values(MAKERS))), MAKERS, ONLY)()

# A diagonal variable can have another variable as its lower bound. Vary how
# that outer variable occurs, including cases where it too must be concrete.
function lower_pair()
    floor = draw(Any[Union{}, Int, Real, Number, Union{Int,Nothing}, Vector, Vector{Int}, Type{Int}])
    W = TypeVar(:W, floor, draw(between(Any[Any, Any, Any, Number, Real, Int], floor, Any)))
    T = TypeVar(:T, W, Any)
    U = TypeVar(:U)
    pair = draw(Any[X -> Tuple{X,X}, X -> Tuple{X,Vararg{X}}, X -> Tuple{X,Tuple{X}},
        X -> Tuple{W,W,X,X}, X -> Tuple{W,X,X}, X -> Tuple{Vector{W},X,X}])
    a = UnionAll(W, UnionAll(T, pair(T)))
    b = UnionAll(W, UnionAll(U, pair(U)))
    chance(0.5) ? (a, b) : (b, a)
end

# Methods whose static parameters bound each other, from above and from below, and what a call gives each of them.
const BOUNDING = "methods whose static parameters bound each other"
const FLOORS = ["Int", "Nothing", "Union{}", "Union{Nothing,Int}", "Real", "Vector", "Type{Int}", "Tuple{Int}"]
const ROOFS = ["Any", "Any", "Int", "Real", "Union{Nothing,Int}", "Union{Int,String}", "Vector", "Type", "Tuple", "Union{}"]
const VALUES = Any[1, 1, 2, nothing, nothing, 0x01, 2.5, "a", [1], Any[1], [nothing], Union{Nothing,Int}[1], (1,), (nothing,), (1, 2), (1, nothing), ([1],),
    Int, Real, Nothing, Vector, Vector{Int}, Union{}, Union{Nothing,Int}, Tuple{Int}]
"The variables and the arguments of a method, as they are written."
function bounded_method()
    vars, bounds = ["W", "V", "U"][1:draw(Any[2, 2, 3])], String[]
    other(i, plain) = i == 1 || chance(0.35) ? draw(plain) :
        (v = vars[draw(1:i-1)]; draw(Any[v, v, v, v, "Union{Nothing,$v}", "Vector{$v}", "AbstractVector{$v}", "Tuple{$v}", "Type{$v}"]))
    for (i, v) in enumerate(vars)
        push!(bounds, draw(Any[() -> "$v<:$(other(i, ROOFS))", () -> "$v>:$(other(i, FLOORS))", () -> "$(other(i, FLOORS))<:$v<:$(other(i, ROOFS))", () -> v])())
    end
    any(b -> count(v -> occursin(v, b), vars) > 1, bounds) || return bounded_method()
    shape(v) = draw(Any[v, v, v, v, v, v, "Vector{$v}", "Tuple{$v}", "Tuple{$v,$v}", "Union{Nothing,$v}", "Type{$v}", "Type{<:$v}", "Vector{<:$v}", "Tuple{$v,$(draw(vars))}"])
    arguments = [chance(0.1) ? draw(["Int", "Real", "Any"]) : shape(chance(0.5) ? vars[end] : draw(vars)) for _ in 1:draw(Any[1, 2, 2, 3])]
    chance(0.1) && (arguments[end] *= "...")
    vars, bounds, arguments
end
"Such a method `f` of its own, or `nothing` if Julia refuses it. A static parameter without a value gives `nothing`."
function bounded_function()
    vars, bounds, arguments = bounded_method()
    f = gensym(:f)
    gives = join(("@isdefined($v) ? Some($v) : nothing" for v in vars), ", ")
    try
        Core.eval(@__MODULE__, Meta.parse("function var\"$f\"(" * join(("::" * a for a in arguments), ", ") * ") where {" * join(bounds, ", ") * "}; Any[$gives]; end"))
    catch e
        e isa InterruptException && rethrow(); return nothing
    end
    g = Base.invokelatest(getglobal, @__MODULE__, f)
    g, only(methods(g)).sig, length(arguments)
end
"The signature without the function. It keeps the variables that no argument mentions, as a method does; `UnionAll` would drop them."
arguments_of(@nospecialize(sig)) = sig isa UnionAll ? ccall(:jl_new_unionall, Any, (Any, Any), sig.var, arguments_of(sig.body)) :
    Tuple{sig.parameters[2:end]...}
bounded() = (for _ in 1:100; f = bounded_function(); f === nothing || return arguments_of(f[2]); end; Tuple{Any})
MAKERS[BOUNDING] = bounded

const KINDS = Any[DataType, UnionAll, Union, Core.TypeofBottom, Core.TypeEq, Core.TypeEgal]
const PAIRS = [
    "two signatures of one function" => () -> two_of(some_sigs()),
    "a call and a signature" => () -> (sigs = some_sigs(); ts = call(draw(sigs)); ts === nothing ? nothing : (Tuple{ts...}, draw(sigs))),
    "a signature with its variables filled in, and one of the same function" => () -> (sigs = some_sigs(); (filled(draw(sigs)), draw(sigs))),
    "where two signatures meet, and one of them" => () -> (sigs = two_of(some_sigs()); (typeintersect(sigs...), draw(sigs))),
    "two types of arguments" => () -> (draw(PIECES), draw(PIECES)),
    "a type and one above it" => () -> (A = draw(PIECES); B = above(A); (A, chance(0.5) ? B : above(B))),
    "an argument's type and one that it fits" => () -> (B = draw(PIECES); B === Any ? nothing : (draw(between(PIECES, Union{}, B)), B)),
    "a field's type and an argument's" => () -> (S = draw(CONCRETE); fieldcount(S) == 0 ? nothing : (fieldtype(S, draw(1:fieldcount(S))), draw(PIECES))),
    "two forms" => () -> (A = small(); B = small(); (formed(A, B), formed(chance(0.7) ? A : small(), chance(0.7) ? B : small()))),
    "a type and a form" => () -> (A = small(); B = small(); T = formed(A, B); (something(concrete(T), A), formed(A, B))),
    "a form with its variables filled in, and the form" => () -> (T = formed(small(), small()); (filled(T), T)),
    "two tuples with variables" => () -> (A = braided(); (A, chance(0.2) ? filled(A) : braided())),
    "two tuples with types inside types" => () -> (nested(), nested()),
    "two tuples grown at random" => grown_pair,
    "two tuples with counts" => () -> (A = counted(); (A, chance(0.2) ? filled(A) : counted())),
    BOUNDING => () -> (bounded(), bounded()),
    "the type of one type, and kinds of types" => () -> (A = draw(PIECES); (Type{chance(0.5) ? A : formed(A, small())}, Union{draw(KINDS),draw(KINDS)})),
]

"Can this be written? Its variables, texts and declarations are numbered on the way."
written(types...) = try
    foreach(ty, types)
    true
catch e
    e isa Export.NoPlace || rethrow()
    false
end

"Up to `n` different questions, half of them with the answer yes. `draw_one` gives two types and a comment, and `answer` rc1's answer."
function questions(n, draw_one, answer)
    asked, found, left = Set{String}(), Tuple[], Dict(true => cld(n, 2), false => fld(n, 2))
    for _ in 1:300n
        a, b, about = draw_one()
        closed(a) && closed(b) && string(a) != string(b) || continue
        name, yes = string(a, " | ", b), answer(a, b)
        (name in asked || left[yes] == 0 || !written(a, b)) && continue
        push!(asked, name)
        push!(found, (a, b, yes, about))
        left[yes] -= 1
        length(found) == n && break
    end
    found
end

const ONLY = get(ENV, "ONLY", "")      # one kind of pair, to look at it closely
# Here compare with rc1 itself even when a concrete call contradicts its yes.
ONLY == "variable lower bounds" && push!(PAIRS, ONLY => lower_pair)
subtypes(n) = questions(n, () -> ((about, pair) = draw(filter(p -> ONLY in ("", p.first), PAIRS)); (something(pair(), (nothing, nothing))..., about)),
    (a, b) -> a <: b && (ONLY == "variable lower bounds" || !contradicted(a, b)))

const SMALL = Any[Int64, Nothing, Bool, Task, Vector{Int64}, Vector{Any}, Vector{Vector{Int64}}, Tuple{}, Tuple{Int64}, Tuple{Nothing}, Tuple{Int64,Int64}, Tuple{Int64,UInt8}, Val{0}, Val{1}]
"rc1 says yes to some pairs of tuples, and a type of values that is below the first and not below the second says that it's wrong."
function contradicted(@nospecialize(a), @nospecialize(b))
    x = Base.unwrap_unionall(a)
    a isa UnionAll && x isa DataType && x.name === Tuple.name && 1 <= length(x.parameters) <= 3 || return false
    most = length(x.parameters)
    each = [SMALL; filter(p -> p isa Type && isconcretetype(p), collect(x.parameters))]
    for n in (Base.isvarargtype(x.parameters[most]) ? (0:most) : (most:most)), c in Iterators.product(ntuple(_ -> each, n)...)
        t = Tuple{c...}
        t <: a && !(t <: b) && return true
    end
    false
end

# ---- 2. More specific

more_specific(@nospecialize(a), @nospecialize(b)) = ccall(:jl_type_morespecific, Cint, (Any, Any), a, b) != 0

"Pairs of signatures that meet, each both ways round. In two thirds neither is inside the other: then rc1's rule is all that decides. A part of them, or all
with ONLY, are tuples made from variables."
function specific(n)
    found, asked = Tuple[], Set{Set{String}}()
    all_sigs = [(s, sigs) for (_, sigs) in SIGNATURES for s in sigs]        # a function with more methods comes up more often
    for _ in 1:1000n
        a, b = if ONLY == "" && chance(0.7)
            s, sigs = draw(all_sigs)
            s, draw(sigs)
        else
            make = get(() -> draw(collect(values(MAKERS))), MAKERS, ONLY)
            make === grown_one ? something(grown_pair(), (Tuple{Any}, Tuple{Any})) : (make(), make())
        end
        names = Set((string(a), string(b)))
        (length(names) == 1 || names in asked || typeintersect(a, b) === Union{}) && continue
        inside = a <: b || b <: a
        (inside ? length(found) % 6 >= 2 : length(found) % 6 < 2) && continue
        written(a, b) || continue
        push!(asked, names)
        push!(found, (a, b, more_specific(a, b), inside ? "" : "neither is inside the other"))
        push!(found, (b, a, more_specific(b, a), last(found[end])))
        length(found) >= n && break
    end
    found
end

# ---- 3. Which method

"A static parameter that nothing determines is its variable, or that and a note that it has no value."
unset(@nospecialize(p)) = p isa Core.SimpleVector ? p[1] : p

function choices(n, functions)
    world = Base.get_world_counter()
    picked, places, methods_ = Any[], IdDict{Method,Int}(), Method[]
    for (f, sigs) in Random.shuffle(RNG, SIGNATURES)
        length(picked) == functions && break
        ms = filter(m -> !haskey(places, m), collect(Method, methods(f)))       # each module has an `include` of its own, all of one type
        length(methods_) + length(ms) <= 400 && all(m -> written(m.sig), ms) || continue
        push!(picked, sigs)
        for m in ms
            places[m] = length(push!(methods_, m)) - 1
            home(m.module)
        end
    end
    found, asked = Tuple[], Set{String}()
    for _ in 1:100n
        sigs = draw(picked)
        types = call(draw(sigs))
        types === nothing && continue
        length(types) > 1 && chance(0.25) && (types[draw(2:length(types))] = draw(LEAVES))      # so that some fit nothing
        string(types) in asked && continue
        written(types...) || continue
        fitting = Base._methods_by_ftype(Tuple{types...}, -1, world)
        all(m -> haskey(places, m.method), fitting) || continue     # a method of another function, for all functions of some kind
        best = Export.K.choose(Tuple{types...}, world)
        push!(asked, string(types))
        push!(found, (types, best === nothing ? app(isempty(fitting) ? "nobody" : "several") :
            app("runs", places[best.method], Any[val(unset(p)) for p in best.sparams]), length(fitting), best))
        length(found) == n && break
    end
    found, methods_
end

# ---- 4. One signature, and its static parameters

"The same for methods whose static parameters bound each other, each of which is called."
function called(n)
    found, asked, left = Tuple[], Set{String}(), Dict(true => cld(9n, 10), false => fld(n, 10))
    for _ in 1:300n
        f = bounded_function()
        f === nothing && continue
        g, sig = f[1], arguments_of(f[2])
        tries = [Any[draw(VALUES) for _ in 1:(f[3] + (Base.isvatuple(Base.unwrap_unionall(sig)) ? draw(-1:1) : 0))] for _ in 1:30]
        for fits in (true, false)
            left[fits] == 0 && continue
            i = findfirst(xs -> Base.invokelatest(applicable, g, xs...) == fits, tries)
            i === nothing && continue
            types = Any[Core.Typeof(x) for x in tries[i]]
            name = string(Tuple{types...}, " | ", sig)
            (name in asked || !written(types..., sig)) && continue
            push!(asked, name)
            given = fits ? Base.invokelatest(g, tries[i]...) : nothing
            push!(found, (types, sig, fits ? Any[x === nothing ? app("none") : app("some", val(something(x))) for x in given] : nothing, given))
            left[fits] -= 1
        end
        length(found) >= n && break
    end
    found
end

function fitted(n)
    ONLY == BOUNDING && return called(n)
    found, asked, left = Tuple[], Set{String}(), Dict(true => cld(3n, 4), false => fld(n, 4))
    for _ in 1:300n
        sig = some_tuple()
        types = call(sig)
        types === nothing && continue
        !isempty(types) && chance(0.4) && (types[draw(1:length(types))] = draw(LEAVES))
        isempty(types) || types[end] isa Core.TypeofVararg && continue
        tt = Tuple{types...}
        name, fits = string(tt, " | ", sig), tt <: sig
        (name in asked || left[fits] == 0 || !written(types..., sig)) && continue
        push!(asked, name)
        env = ccall(:jl_type_intersection_with_env, Any, (Any, Any), tt, sig)[2]
        push!(found, (types, sig, fits ? Any[unset(p) isa TypeVar ? app("none") : app("some", val(p)) for p in env] : nothing, env))
        left[fits] -= 1
        length(found) == n && break
    end
    found
end

# ---- The module

function main(n, seed, path)
    n, seed = parse(Int, n), parse(Int, seed)
    Random.seed!(RNG, seed)
    start_export()
    below = subtypes(n)
    more = specific(n)
    calls, methods_ = choices(ONLY == "" ? n : 1, 40)
    fitting = fitted(ONLY == "" ? cld(n, 2) : n)
    write_questions(n, seed, path, below, more, calls, methods_, fitting)
end

function start_export()
    for (name, from) in ("runs" => "julia.Rows", "nobody" => "julia.Rows", "several" => "julia.Rows", "Choice" => "julia.Rows", "Bool" => "std.Bool", "Option" => "std.Option")
        Export.MODULE_OF[name] = from
        push!(Export.TAKEN, name)
    end
    foreach(name -> push!(Export.TAKEN, name), ("defs", "subtypes", "specific", "fitted", "a_method"))
    Export.begin_with_the_known()
end

function write_questions(n, seed, path, below, more, calls, methods_, fitting)
    declarations = Export.declarations([]; with_fields = false)

    said(x) = Export.plainly(x)
    asked(qs, sign) = [(string("(", whole(ty(a)), ", ", whole(ty(b)), ", ", yes, ")"),
        string(i - 1, " ", said(a), "  ", sign, "  ", said(b), about == "" ? "" : string("    (", about, ")"))) for (i, (a, b, yes, about)) in enumerate(qs)]
    fits(k) = string(k, k == 1 ? " fits" : " fit")
    Export.write_module(path, function (io)
            println(io, "-- Questions about types and methods, with the answers of Julia 1.14.0-rc1. Written by tools/questions.jl ", n, " ", seed, ".")
            println(io, "-- subtypes: is the first a subtype of the second? ", count(q -> q[3], below), " yes, ", count(q -> !q[3], below), " no.")
            println(io, "-- specific: is the first signature more specific than the second? ", count(q -> q[3], more), " yes, ", count(q -> !q[3], more), " no.")
            println(io, "-- choices: which method runs, by its place in `events`? ", length(calls), " calls: ", count(c -> c[4] !== nothing, calls), " run one, ",
                count(c -> c[3] == 0, calls), " fit none, ", count(c -> c[4] === nothing && c[3] > 0, calls), " are ambiguous.")
            println(io, "-- The types are declared without their fields, and the methods have no code.\n--")
        end, function (io)
            Export.write_declarations(io, declarations)
            println(io, "\nabbrev a_method : Ty → Text → ℕ → ℕ → S.Event")
            println(io, "a_method sig name home k = adds (record { sig = sig; name = name; home = home; body = none; generator = none; object = start k; table = none })")
            Export.a_list(io, "events", "S.Event", [(string("a_method ", Export.part(ty(m.sig)), " ", whole(text(m.name)), " ", home(m.module), " ", 1_000_000 + i),
                string(i - 1, " ", said(m))) for (i, m) in enumerate(methods_)])
            println(io, "\nabbrev pub defs : S.Defs\ndefs = record { types = declarations; modules = modules; events = events }")
            Export.a_list(io, "pub subtypes", "(Ty × Ty × Bool)", asked(below, "<:"))
            Export.a_list(io, "pub specific", "(Ty × Ty × Bool)", asked(more, "before"))
            Export.a_list(io, "pub choices", "(List Ty × Choice)", [(string("(", whole(Any[ty(T) for T in types]), ", ", whole(answer), ")"),
                string(i - 1, " ", said(Tuple{types...}), "    ", fits(k), best === nothing ? "" : string(", ", said(best.method)))) for (i, (types, answer, k, best)) in enumerate(calls)])
            Export.a_list(io, "pub fitted", "(List Ty × Ty × Option (List (Option Val)))", [(string("(", whole(Any[ty(T) for T in types]), ", ", whole(ty(sig)), ", ",
                want === nothing ? "none" : string("some ", Export.part(want)), ")"), string(i - 1, " ", said(Tuple{types...}), "  fits  ", said(sig), want === nothing ? "?  no" : string("?  ", env)))
                for (i, (types, sig, want, env)) in enumerate(fitting)])
        end)
    println(path, ": ", length(below), " subtypes, ", length(more), " specific, ", length(calls), " choices among ", length(methods_), " methods, ",
        length(declarations), " declarations")
end

include("flood.jl")
include("families.jl")
include("choices.jl")
end

if abspath(PROGRAM_FILE) == @__FILE__
    ways = Dict("--flood" => Questions.flood, "--families" => Questions.families, "--pairs" => Questions.pairs_again, "--shrink" => Questions.shrink, "--judge" => Questions.judge, "--contradictions" => Questions.contradictions)
    !isempty(ARGS) && haskey(ways, ARGS[1]) ? ways[ARGS[1]](ARGS[2:end]...) : Questions.main(ARGS...)
end
