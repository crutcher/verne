# A method of Base's `+` whose arguments aren't all of the program's types (#2082): which of Base's methods
# it beats depends on Base's methods for `Int`, which Verne doesn't hold as data.
# Lifted by: #2993
struct T
    x::Int
end
Base.:+(a::T, b::Int) = T(a.x + b)
println((T(1) + 2).x)
