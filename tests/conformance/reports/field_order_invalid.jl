# An order a load can't take (#3307): rc2's `ConcurrencyViolationError`, uncaught.
mutable struct P
    x::Int
end
p = P(1)
getfield(p, :x, :release)
