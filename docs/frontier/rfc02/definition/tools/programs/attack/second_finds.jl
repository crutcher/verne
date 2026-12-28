# Second attack, 2026-12-26: parameters in normal form, `new(x...)` with too few values, `NTuple{2,Union{}}`, definitions that rc1 refuses
macro new(T, args...) esc(Expr(:new, T, args...)) end
macro splatnew(T, x) esc(Expr(:splatnew, T, x)) end
macro top(block)
    steps = Any[]
    function step(x)
        x isa LineNumberNode && return
        x isa Expr && x.head in (:toplevel, :block) && return foreach(step, x.args)
        y = Meta.lower(__module__, x)
        y isa Expr && y.head === :toplevel && return foreach(step, y.args)
        y isa Symbol && (y = Meta.lower(__module__, :(Core.getglobal($__module__, $(QuoteNode(y))))))
        push!(steps, :(ccall(:jl_eval_thunk, Any, (Any, Any, Cint), $__module__, $(QuoteNode(y.args[1])), 1)))
    end
    step(block)
    esc(Expr(:block, steps...))
end
told(x) = x isa TypeVar ? :tv : x isa String ? Symbol(x) : x isa Union{Symbol,Type,Bool,Int,UInt8,Float64,Nothing,Char} ? x : typeof(x)
function err(f)
    try
        r = f()
        (:ok, told(r))
    catch e
        (typeof(e).name.name, ntuple(i -> isdefined(e, i) ? told(getfield(e, i)) : :undef, nfields(e))...)
    end
end
lat(f, a...) = Base.invokelatest(f, a...)
glo(x) = Base.invokelatest(getglobal, @__MODULE__, x)
# types as parameters are put in a normal form
g1(::Type{T}) where T = Vector{Tuple{S} where S<:T}
t001() = (Vector{Tuple{T} where T<:Real} === Vector{Tuple{Real}}, g1(Real) === Vector{Tuple{Real}}, typeof(g1(Real)(undef, 0)) === Vector{Tuple{Real}})
same(x::T, y::T) where T = true
same(x, y) = false
t002() = same(Vector{Tuple{T} where T<:Real}(undef, 0), Vector{Tuple{Real}}(undef, 0))
t003() = (Vector{Array{T,N} where {N,T}} === Vector{Array}, Tuple{Vararg{Array{T,N} where {N,T}}} === Tuple{Vararg{Array}}, Vector{Array{T,N} where {T,N}} === Vector{Array})
mutable struct Hold{T}; n::Int; end
seen(tab, ::Type{T}) where T = get!(() -> Ref(0), tab, T)
t004() = (tab = IdDict{Any,Any}(); a = seen(tab, Vector{Tuple{T} where T<:Real}); b = seen(tab, Vector{Tuple{Real}}); a === b)
# a tuple with a field that has no value
own(::Type{T}) where T = NTuple{2,T}
t005() = err(() -> own(Union{}))
t006() = err(() -> NTuple{1,Union{}})
t007() = err(() -> Tuple{Vararg{Union{},2}})
# new with fewer values than fields
struct Pair2; a; b; Pair2(x...) = new(x...); end
t008() = err(() -> Pair2(1))
t009() = nfields(Pair2(1))
struct Pair3; a; b; c; Pair3(x) = new(x...); end
t010() = (err(() -> Pair3((1, 2))), err(() -> Pair3([1, 2])), Pair3((1, 2, 3)).c)
struct Pnt; x::Int; y::Int; Pnt(x...) = new(x...); end
t011() = err(() -> Pnt(1))
# method definitions that rc1 refuses
t012() = err(() -> (@top begin; q12(x::Vararg{Int}, y) = 1; end; lat(glo(:q12), 1)))
t013() = err(() -> (@top begin; (x::Vararg{Int,2})(y) = 1; end; 1))
t014() = err(() -> (@top begin; q14(x::Union{}) = 1; end; length(methods(glo(:q14)))))
t015() = err(() -> (@top begin; struct S15{T}; a::T{Int}; end; end; 1))
t016() = err(() -> fieldtype(NamedTuple, 1))
t017() = err(() -> (@top begin; q17(x::1) = 1; end; 1))
