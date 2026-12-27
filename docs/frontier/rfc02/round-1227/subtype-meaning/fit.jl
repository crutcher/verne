# Two senses of "fits". Neither arbitrary supertypes nor other complete
# paths have to give the parameter value returned by a method.
@assert VERSION == v"1.14.0-rc1"
single(x::T) where T = T
@assert Int !== Any && 1 isa Int && 1 isa Any
@assert single(1) === Int

pair(x::Union{S,T}, y::Union{S,T}) where {T,S} = (S,T)
fits(s, t) = (1, true) isa Tuple{Union{s,t}, Union{s,t}}
@assert fits(Int, Bool) && fits(Bool, Int)
@assert pair(1, true) === (Int, Bool)
println(single(1), " ", pair(1,true))

# A pin to bottom still fixes a parameter. Check both directions of
# the bound on the same arguments as method_static_bound_pin.jl.
upper_pin(x::Type{S}, y::T) where {T,S<:T} = (S,T)
lower_pin(x::Type{S}, y::T) where {S,T>:S} = (S,T)
@assert (Tuple{Type{S},T} where {T,S<:T}) == (Tuple{Type{S},T} where {S,T>:S})
@assert upper_pin(Union{},1) === (Union{},Int)
try
    lower_pin(Union{},1)
    error("expected the order bug on rc1")
catch e
    @assert e isa UndefVarError && e.scope === :static_parameter && e.var === :T
end
