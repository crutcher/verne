# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0241 is one program asking for Base.ImmutableDict.
# which on the original calls selected dict.jl:811.

# base/boot.jl:1254-1266
struct Pair{A, B}
    first::A
    second::B
    # if we didn't inline this, it's probably because the callsite was actually dynamic
    # to avoid potentially compiling many copies of this, we mark the arguments with `@nospecialize`
    # but also mark the whole function with `@inline` to ensure we will inline it whenever possible
    # (even if `convert(::Type{A}, a::A)` for some reason was expensive)
    Pair(a, b) = new{typeof(a), typeof(b)}(a, b)
    function Pair{A, B}(@nospecialize(a), @nospecialize(b)) where {A, B}
        @inline
        return new(a::A, b::B)
    end
end

# base/pair.jl:54
# In Main, getindex → Base.getindex.
Base.getindex(p::Pair,i::Int) = getfield(p,i)

# base/dict.jl:776-783
struct ImmutableDict{K,V} <: AbstractDict{K,V}
    parent::ImmutableDict{K,V}
    key::K
    value::V
    ImmutableDict{K,V}() where {K,V} = new() # represents an empty dictionary
    ImmutableDict{K,V}(key, value) where {K,V} = (empty = new(); new(empty, key, value))
    ImmutableDict{K,V}(parent::ImmutableDict, key, value) where {K,V} = new(parent, key, value)
end

# base/dict.jl:811
ImmutableDict(KV::Pair{K,V}) where {K,V} = ImmutableDict{K,V}(KV[1], KV[2])

# Calls
v0 = ImmutableDict(Pair(0, 0))
println((v0.key, v0.value))
v1 = ImmutableDict(Pair(1, 0))
println((v1.key, v1.value))
v2 = ImmutableDict(Pair(-1, 0))
println((v2.key, v2.value))
v3 = ImmutableDict(Pair(2, 0))
println((v3.key, v3.value))
v4 = ImmutableDict(Pair(-7, 0))
println((v4.key, v4.value))
v5 = ImmutableDict(Pair(42, 0))
println((v5.key, v5.value))
v6 = ImmutableDict(Pair(typemin(Int), 0))
println((v6.key, v6.value))
v7 = ImmutableDict(Pair(typemax(Int), 0))
println((v7.key, v7.value))
