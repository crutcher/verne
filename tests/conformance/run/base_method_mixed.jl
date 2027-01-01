# A method of Base's `+` whose arguments aren't all of the program's types (#2082, #2993).
struct T
    x::Int
end
Base.:+(a::T, b::Int) = T(a.x + b)
println((T(1) + 2).x)
