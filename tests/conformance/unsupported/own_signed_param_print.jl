# Lifted by: #4424
# Base's `show(io, n::Signed)` asks for a `flipsign`: Julia throws, the default text would be wrong.
struct M{T} <: Signed
    x::T
end
try
    println(M(1))
catch e
    println(e isa MethodError)
end
