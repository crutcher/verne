# A struct below a type for which Base has a `show` of its own (#1071): rc2's `show(io, n::Signed)` asks for a
# `flipsign`, which the program doesn't give, so rc2 throws (caught); the default text, `M(1)`, would be wrong (R4611).
# Lifted by: #4424
struct M <: Signed
    x::Int
end
println(1)
try
    println((M(1), 2))
catch e
    println(typeof(e))
end
