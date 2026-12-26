# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0597 is one program asking for Base.OneTo.
# which on the original calls selected range.jl:514.

# base/range.jl:485
abstract type AbstractOneTo{T} <: AbstractUnitRange{T} end

# base/number.jl:364
zero(::Type{T}) where {T<:Number} = convert(T,0)

# base/range.jl:494-514
struct OneTo{T<:Integer} <: AbstractOneTo{T}
    stop::T # invariant: stop >= zero(stop)
    function OneTo{T}(stop) where {T<:Integer}
        throwbool(r)  = (@noinline; throw(ArgumentError("invalid index: $r of type Bool")))
        T === Bool && throwbool(stop)
        return new(max(zero(T), stop))
    end

    function OneTo{T}(r::AbstractRange) where {T<:Integer}
        throwstart(r) = (@noinline; throw(ArgumentError("first element must be 1, got $(first(r))")))
        throwstep(r)  = (@noinline; throw(ArgumentError("step must be 1, got $(step(r))")))
        throwbool(r)  = (@noinline; throw(ArgumentError("invalid index: $r of type Bool")))
        first(r) == 1 || throwstart(r)
        step(r)  == 1 || throwstep(r)
        T === Bool && throwbool(r)
        return new(max(zero(T), last(r)))
    end

    global unchecked_oneto(stop::Integer) = new{typeof(stop)}(stop)
end
OneTo(stop::T) where {T<:Integer} = OneTo{T}(stop)

# Calls
println(OneTo(0).stop)
println(OneTo(1).stop)
println(OneTo(-1).stop)
println(OneTo(2).stop)
println(OneTo(-7).stop)
println(OneTo(42).stop)
println(OneTo(typemin(Int)).stop)
println(OneTo(typemax(Int)).stop)
