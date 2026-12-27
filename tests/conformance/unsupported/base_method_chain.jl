# A program's `isless` reached through Base's own generic `<` (#2082): rc1's `<(x, y)` calls `isless`.
# The builtin `<` meets the program's method, and Base's source has no `<` yet.
# Lifted by: #2082
struct T
    x::Int
end
Base.isless(a::T, b::T) = a.x < b.x
println(T(1) < T(2))
