# The field builtins with a memory order (#3307), on fields that aren't atomic: rc2's
# `ConcurrencyViolationError` for any order but `:not_atomic`, `invalid atomic ordering` for one the
# access can't take, and its `TypeError` for an order that isn't a symbol. Verne runs one task, so an
# order changes no value read or written, only the errors.
mutable struct P
    x::Int
    y
end

p = P(1, 2)
println(getfield(p, :x, :not_atomic), " ", getfield(p, :y, :not_atomic, true), " ", getfield(p, :x, false))
for o in (:unordered, :monotonic, :acquire, :release, :acquire_release, :sequentially_consistent, :bogus)
    try
        getfield(p, :x, o)
    catch e
        println("getfield ", o, ": ", e)
    end
    try
        setfield!(p, :y, 5, o)
    catch e
        println("setfield! ", o, ": ", e)
    end
    try
        isdefined(p, :y, o)
    catch e
        println("isdefined ", o, ": ", e)
    end
end
println(setfield!(p, :x, 7, :not_atomic), " ", p)
println(setfield!(p, 2, "two", :not_atomic), " ", p)
println(isdefined(p, :x, :not_atomic), " ", isdefined(p, 2, :not_atomic))
for (f, w) in ((:z, :z), (3, 3), (0, 0))
    try
        isdefined(p, f, :not_atomic)
    catch e
        println("isdefined ", w, ": ", e)
    end
end
println(isdefined(p, :z))

# An immutable value's fields are never atomic.
t = (10, 20)
println(getfield(t, 1, :not_atomic), " ", getfield(t, 2, true))
try
    getfield(t, 1, :sequentially_consistent)
catch e
    println(e)
end
try
    getfield(t, 1, :release)
catch e
    println(e)
end
struct Q
    a::Int
end
q = Q(3)
println(getfield(q, :a, :not_atomic))
try
    getfield(q, :a, :monotonic)
catch e
    println(e)
end

# Through `getproperty` and `setproperty!` with an order, Base's methods on the builtins.
println(getproperty(p, :x, :not_atomic))
println(setproperty!(p, :x, 0x09, :not_atomic), " ", p)
try
    getproperty(p, :y, :acquire)
catch e
    println(e)
end
try
    setproperty!(p, :y, 1, :release)
catch e
    println(e)
end
