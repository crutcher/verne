# Fields declared `@atomic` (#3307): rc2 marks them atomic in the type, so an access with an order reads and
# writes them, one in `:not_atomic` (or a write with none, as `s.x = v` is) is its
# `ConcurrencyViolationError`, and a plain read takes either kind. `const @atomic` is both. Verne runs one
# task, so an order changes no value, only the errors.
mutable struct S
    @atomic x::Int
    y
    const @atomic z::Int
    Base.@atomic w
end

s = S(1, 2, 3, 4)
println(@atomic s.x)
println(@atomic :acquire s.x)
println(s.x, " ", s.y, " ", s.z, " ", s.w)
@atomic s.x = 10
@atomic :release s.w = "four"
println(s.x, " ", s.w)
println(getfield(s, :x, :monotonic), " ", getfield(s, :z, :sequentially_consistent), " ", getfield(s, :x))
println(setfield!(s, :x, 11, :unordered), " ", s.x)
println(isdefined(s, :x, :acquire), " ", isdefined(s, :y, :not_atomic))
try
    s.x = 12
catch e
    println("s.x = 12: ", e)
end
try
    getfield(s, :x, :not_atomic)
catch e
    println("getfield :not_atomic: ", e)
end
try
    setfield!(s, :x, 12, :not_atomic)
catch e
    println("setfield! :not_atomic: ", e)
end
try
    @atomic s.y
catch e
    println("@atomic s.y: ", e)
end
try
    @atomic s.z = 5
catch e
    println("@atomic s.z = 5: ", e)
end
try
    s.z = 5
catch e
    println("s.z = 5: ", e)
end
try
    isdefined(s, :x, :not_atomic)
catch e
    println("isdefined :not_atomic: ", e)
end
println(s.x, " ", s.y, " ", s.z, " ", s.w)

# Defining the struct again, the same, is its redefinition.
mutable struct S
    @atomic x::Int
    y
    const @atomic z::Int
    Base.@atomic w
end
println(S(5, 6, 7, 8).z)
