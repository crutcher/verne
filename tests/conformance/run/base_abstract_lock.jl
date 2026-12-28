# rc2's `abstract type AbstractLock end` (base/condition.jl:18) as Base's own type (#2720): Base makes it
# public without exporting it, so it is `Base.AbstractLock` by its path, and a program's lock may subtype it.
println(Base.AbstractLock)
println(Base.AbstractLock <: Any, " ", Base.AbstractLock === Base.AbstractLock)
println((Base.AbstractLock, 1))
println(repr(Base.AbstractLock))
import Base: AbstractLock
struct CountLock <: AbstractLock
    n::Int
end
println(CountLock(1) isa Base.AbstractLock, " ", CountLock <: AbstractLock, " ", CountLock(2))
println(Int <: AbstractLock)
