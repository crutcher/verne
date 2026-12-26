# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0062 is one program asking for Pair.
# which on the original calls selected boot.jl:1261.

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

# Calls
v0 = Pair("", 0)
println((v0.first, v0.second))
v1 = Pair("a", 1)
println((v1.first, v1.second))
v2 = Pair("é", -1)
println((v2.first, v2.second))
v3 = Pair("ab cd", 2)
println((v3.first, v3.second))
v4 = Pair("βγ", -7)
println((v4.first, v4.second))
v5 = Pair("a\nb", 42)
println((v5.first, v5.second))
