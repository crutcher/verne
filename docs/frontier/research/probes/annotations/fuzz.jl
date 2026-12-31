# Every method of Base with a claim of its own, called with ordinary and with odd arguments that its signature admits.
#
#   julia --startup-file=no --compile=min fuzz.jl [FROM [TO [CALLS]]]
#
# `--compile=min`, so that the call is made as written: no claim is used to drop it or to answer it beforehand.
# `run.ts` starts this again behind a method that crashed or didn't come back. Output, tab-separated:
#   at      N  FILE:LINE  FUNCTION          before a method is tried
#   alive                               every 100 tries
#   call    N  CALL                         before a call, if the method's claim is that it ends
#   broken  N  SETTING  FILE:LINE  FUNCTION  WHAT
#   done    N  CALLS                        calls that fitted; 0 means that nothing here fits the signature
const FROM = isempty(ARGS) ? 1 : parse(Int, ARGS[1])
const TO = length(ARGS) < 2 ? typemax(Int) : parse(Int, ARGS[2])
const CALLS = length(ARGS) < 3 ? 4000 : parse(Int, ARGS[3])
const NOT_CALLED = (:__safe_getindex, :__safe_setindex!, :log_proc1, :memcpy, :memmove, :memset, :memcmp) # undefined for a wrong index or pointer

function methods_with_claims()
    seen = Set{Module}(); out = Method[]
    function walk(mod)
        mod in seen && return
        push!(seen, mod)
        for n in names(mod; all = true, imported = true)
            isdefined(mod, n) && !Base.isdeprecated(mod, n) || continue
            v = getglobal(mod, n)
            v isa Module && (parentmodule(v) === mod || v === Core) && walk(v)
        end
    end
    walk(Base)
    Base.visit(Core.methodtable) do m
        m isa Method && m.purity != 0 && (m.module in seen) && push!(out, m)
    end
    unique!(sort!(out; by = m -> (string(m.file), m.line, string(m.sig))))
end

struct Plain; a::Int; b::Any; end
struct Odd{T}; x::T; y::Int8; end
struct Nil end
mutable struct Box; x::Any; end
abstract type Abs{T} end
primitive type P24 24 end
body(T) = Base.unwrap_unionall(T)
const TV = TypeVar(:T, Union{}, Integer)
const S = "aé√🎈\n"
const POOL = Any[
    0, 1, 2, 3, -1, 7, 63, 64, 65, typemax(Int), typemin(Int), typemax(Int) - 1, Int8(0), Int8(1), Int8(5), typemin(Int8), typemax(Int8),
    Int16(3), typemin(Int16), Int32(0), Int32(1), Int32(9), typemin(Int32), UInt8(0), 0x01, 0xff, UInt16(9), 0x00000001, 0x00000007, UInt(0), UInt(1), typemax(UInt),
    Int128(3), typemin(Int128), UInt128(4), typemax(UInt128), true, false, big(0), big(1), big(3), -big(2), big(2)^70, 1 // 2, -3 // 7, 1 // 0, big(1) // 3, 25 // 8,
    0.0, -0.0, 1.0, -1.5, 1e300, 5e-324, Inf, -Inf, NaN, reinterpret(Float64, 0xfff8000000000123), 0x1p30, 0.0f0, 1.5f0, floatmax(Float32), Inf32, NaN32, 1.0f-45,
    Float16(0), Float16(2.5), floatmax(Float16), Inf16, NaN16, big"1.5", big"NaN", 1.0 + 2.0im, π, ℯ, MathConstants.γ, MathConstants.φ, MathConstants.catalan,
    RoundNearest, RoundUp, RoundDown, RoundToZero, RoundFromZero, RoundNearestTiesAway, RoundNearestTiesUp,
    'a', 'Z', 'é', '√', '🎈', '\0', '\n', '\U10ffff', '\xff', '\xc0', '\xe2\x88', reinterpret(Char, 0xf8888080), '\xc0\x80', '\xed\xa0\x80', reinterpret(Char, 0xffffffff), reinterpret(Char, 0xf7bfbfbf), reinterpret(Char, 0x00000001),
    "", "a", "a\n", "\r\n", "\n", "\r", S, "\xff", "\xe2\x88", "\x80\x80", "a\xc3", "é", "nul\0in", "x"^40, "x"^300,
    SubString(S, 2, 4), SubString("abc", 2, 2), SubString("abc", 2, 1), SubString("a\r\n", 1, 3),
    [Base.raw_substring(S, i, n) for i in 1:5 for n in 0:4]...,
    :a, :b, :c, :x, :y, Symbol(""), Symbol("é"), Symbol("a b"), Symbol("\xff"), :name, :parameters, Symbol("1"),
    (), (1,), (1, 2, 3), (:a,), (:a, :b), (:b, :c), (:a, :a), (:x, :y, :a), (true, false), (true,), (1, "a", :b), (UInt64(1), UInt64(2), UInt64(3), UInt64(4)), Base.HASH_SECRET, (missing, true), (("a", "b"), ("c",)), (("",),), ((SubString("xy", 2, 2),),), ((),),
    (; a = 1), (; b = 2.0, c = "x"), (;), (; a = 1, b = :q), (; x = 1, y = nothing, a = missing),
    nothing, missing, Nil(), Plain(1, 2), Odd(1.5, Int8(1)), Odd{Any}(1, Int8(0)), Box(1), Ref(1), Some(1), 1 => 2, :a => 1, 1:3, 1:0, 1:2:9, Base.OneTo(4), 1.0:3.0, r"a", Val(1), Val(8), Val(:a),
    Int[], [1, 2, 3], [1.0, NaN], UInt8[], UInt8[1, 2, 3], collect(0x00:0xff), Any[], Any[1, "a", nothing], Union{Int,Missing}[1, missing], ["a", "b"], Vector{String}(undef, 3), Vector{Union{}}(undef, 0),
    Vector{Nothing}(undef, 5), [Nil(), Nil()], [Odd(1, Int8(2))], Vector{Any}(undef, 2), fill(1.0, 2, 3), fill("s", 2, 2, 2), Matrix{Any}(undef, 0, 3), fill(3), sizehint!([1], 40), popfirst!([[1, 2], [3]]), (v = collect(1:9); popfirst!(v); popfirst!(v); v), BitVector([1, 0]),
    view([1, 2, 3], 2:3), view(UInt8[1, 2, 3], 2:3), view(collect(0x00:0xff), 1:2:101), Base.CodeUnits("abc"),
    Memory{Int}(undef, 0), Memory{Any}(undef, 3), Memory{UInt8}(undef, 4), Memory{Nil}(undef, 3), Memory{Union{Int,Missing}}(undef, 2), Memory{String}(undef, 2), AtomicMemory{Int}(undef, 2),
    memoryref(Memory{Any}(undef, 3)), memoryref(Memory{Int}(undef, 3), 2), Core.svec(), Core.svec(1, 2), Core.svec(Int, String), Core.svec(Vector{Int}, Set{Int}, 3),
    Any, Union{}, Int, Float64, String, Symbol, Bool, Nothing, Char, BigInt, Type, DataType, UnionAll, Union, Core.TypeofBottom, Module, Function, Integer, Number, Real, AbstractString, Method, Core.SimpleVector, Task, Array, Vector, Matrix, Vector{Int}, Vector{Integer}, Vector{<:Integer}, Vector{T} where T<:Real,
    Tuple, Tuple{}, Tuple{Int}, Tuple{Int,String}, Tuple{Vararg{Int}}, Tuple{Int,Vararg{Any}}, NTuple{3,Int}, NTuple{N,Int} where N, Tuple{Vararg{T,N}} where {T,N}, Tuple{1,2}, Tuple{:a}, Tuple{T} where T, Tuple{T,T} where T<:Real, Tuple{Union{Int,Char},Bool}, Tuple{TV}, body(Tuple{T,Vararg{T}} where T),
    NamedTuple, NamedTuple{(:a,),Tuple{Int}}, NamedTuple{(:a, :b)}, NamedTuple{(),Tuple{}}, body(NamedTuple), body(NamedTuple{(:a, :b)}), body(NamedTuple{N,Tuple{Int}} where N), NamedTuple{(:a,),<:Tuple{Any}}, body(NamedTuple{(:a,),T} where T<:Tuple{Any}),
    Union{Int,String}, Union{Int,Missing}, Union{Vector{T},Set{T}} where T, Union{Nothing,TV}, Plain, Odd, Odd{Int}, Odd{Any}, Odd{<:Integer}, body(Odd), Odd{TV}, Nil, Box, Abs, Abs{Int}, Abs{1}, body(Abs), P24, Ptr, Ptr{Nothing}, Ref, Ref{Int}, Base.RefValue, Complex, Complex{Float64}, Rational{Int8}, Pair, Pair{Int,Any}, Dict, Dict{Int,String}, body(Dict), Set, AbstractArray, AbstractArray{Int}, AbstractVector, Array{Int,3}, Array{Int,N} where N, body(Array), Type{Int}, Type{<:Integer}, Type{T} where T, typeof(sin), typeof(Int), Memory, Memory{Int}, GenericMemory, Val, Val{1}, Val{(1, 2)},
    TV, TypeVar(:N), Int.name, Array.body.body.name, Tuple.name, Vararg, Vararg{Int}, Vararg{Int,2}, Vararg{TV}, Main, Base, Core, Base.Math, Base.Iterators, Module(:Alone), Module(:Alone, false, false),
    sin, +, *, identity, isodd, x -> x, typeof, Core.Compiler, Base.HasLength(), Base.HasShape{1}(), Base.SizeUnknown(), (:), IdDict(), Dict(1 => 2), Dict{Any,Any}(), Set([1]),
    Base.PersistentDict{Any,Any}(), Base.PersistentDict(1 => 2), Base.PersistentDict(1 => 2, 3 => 4), Base.PersistentDict(:a => "x"),
    Base.HashArrayMappedTries.HashState(1), Base.HashArrayMappedTries.HashState(:a), Base.HashArrayMappedTries.HAMT(1 => 2), Base.HashArrayMappedTries.HAMT(:a => :b),
    :(x + 1), QuoteNode(:a), LineNumberNode(1), GlobalRef(Base, :sin), stdout, Base.default_access_order,
]

mutable_arg(x) = x isa Array || x isa Memory || x isa Dict || x isa Base.HashArrayMappedTries.HAMT
fresh(x) = x isa Base.HashArrayMappedTries.HAMT ? typeof(x)(x.data, x.bitmap) : mutable_arg(x) ? copy(x) : x
same_content(a, b) = a isa Union{Array,Memory} ? size(a) == size(b) && all(i -> isassigned(a, i) == isassigned(b, i) && (!isassigned(a, i) || a[i] === b[i]), eachindex(a)) : a isa Base.HashArrayMappedTries.HAMT ? a.data === b.data && a.bitmap === b.bitmap : isequal(a, b)
ignored(e) = e isa OutOfMemoryError || e isa StackOverflowError || e isa InterruptException
short(x) = (s = try sprint(show, x; context = :limit => true) catch; string("a ", typeof(x)) end; replace(first(s, 90), '\t' => ' ', '\n' => ' '))

# a cheap generator, so that a run can be repeated
const STATE = Ref(UInt64(3949)); pick(n) = (STATE[] = STATE[] * 6364136223846793005 + 1442695040888963407; Int((STATE[] >> 33) % n) + 1)

function outcome(f, args, kws)
    try (true, Base.invokelatest(f, args...; kws...)) catch e; ignored(e) ? (nothing, e) : (false, e) end
end

function try_method(n, m)
    where_ = string(replace(String(m.file), r"^.*/base/|^\./" => ""), ':', m.line)
    println("at\t$n\t$where_\t$(m.name)"); flush(stdout)
    ov = Base.decode_effects_override(m.purity)
    sig = Base.unwrap_unionall(m.sig).parameters
    F = Base.rewrap_unionall(sig[1], m.sig)
    f = if F isa DataType && Base.issingletontype(F) F.instance
    elseif F isa DataType && F <: Type && !(F.parameters[1] isa TypeVar) F.parameters[1]
    else nothing end
    (m.name in NOT_CALLED || any(p -> Base.unwrapva(p) isa DataType && Base.unwrapva(p) <: Ptr, sig[2:end])) && return println("done\t$n\tundefined")
    fs = f === nothing ? Any[x for x in POOL if x isa F] : Any[f]
    fits(p) = (T = p isa Core.TypeofVararg ? Base.unwrapva(p) : p; T = T isa TypeVar ? T.ub : T; T = Base.rewrap_unionall(T, m.sig); Any[x for x in POOL if x isa T])
    pools = Any[fits(p) for p in sig[2:end]]
    (isempty(fs) || any(isempty, pools) && !(m.isva && all(!isempty, pools[1:end-1]))) && return println("done\t$n\t0")
    told = Set{Symbol}(); calls = 0
    tell(s, what) = s in told || (push!(told, s); println("broken\t$n\t$s\t$where_\t$(m.name)\t$what"))
    names_ = length(sig) - 1; loops = ov.terminates_globally || ov.terminates_locally
    for i in 1:CALLS
        i % 100 == 0 && (println("alive"); flush(stdout))
        g = fs[pick(length(fs))]
        k = m.isva ? names_ - 1 + pick(4) - 1 : names_
        picked = Any[pools[min(i, end)] for i in 1:k]
        any(isempty, picked) && continue
        args = Any[p[pick(length(p))] for p in picked]
        Tuple{Core.Typeof(g),map(Core.Typeof, args)...} <: m.sig || continue
        (try which(g, Tuple{map(Core.Typeof, args)...}) catch; nothing end) === m || continue
        calls += 1
        shown() = string(m.name, "(", join(map(short, args), ", "), ")")
        loops && (println("call\t$n\t", shown()); flush(stdout))
        a = map(fresh, args); before = map(fresh, a)
        ok, x = outcome(g, a, ())
        ok === nothing && continue
        ok || !ov.nothrow || tell(:nothrow, shown() * " throws " * string(typeof(x)))
        ov.effect_free && !all(i -> !mutable_arg(a[i]) || same_content(a[i], before[i]), eachindex(a)) && tell(:effect_free, shown() * " changes an argument")
        if ov.consistent
            ok2, y = outcome(g, a, ())
            ok2 === nothing || ok2 === ok && (!ok && typeof(x) === typeof(y) || ok && x === y) ||
                tell(:consistent, shown() * (ok && ok2 && isequal(x, y) ? " answers with a new object each time" : " answers $(short(x)), then $(short(y))"))
        end
    end
    println("done\t$n\t$calls")
end

const ALL = methods_with_claims()
FROM == 0 ? println(length(ALL)) : foreach(n -> try_method(n, ALL[n]), FROM:min(TO, length(ALL)))
println("end")
