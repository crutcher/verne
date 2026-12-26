# Second attack, 2026-12-26: `new` of types that have no instances, by hand-made expressions, and `fieldtype` of `NamedTuple`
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
abstract type Ab end
struct Two; a; b; end
struct Par{T}; a::T; end
t001() = err(() -> @new(Ab))
t002() = typeof(@new(Ab)) === Ab
t003() = err(() -> @new(Two, 1, 2, 3))
t004() = err(() -> @new(Par, 1))
t005() = err(() -> @new(Union{Two,Par{Int}}, 1))
t006() = err(() -> @new(Tuple, 1))
t007() = err(() -> @new(Vector{Int}))
t008() = err(() -> fieldtype(NamedTuple, 1))
t009() = err(() -> fieldtype(NamedTuple, :a))
t010() = err(() -> fieldtype(NamedTuple{(:a,)}, 1))
t011() = err(() -> fieldtype(Tuple{Vararg{Int}}, 5))
t012() = err(() -> fieldtype(Tuple, 1))
