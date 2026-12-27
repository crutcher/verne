# A program's `<` reached through Base's own generic `>` (#2082): rc1's `>(x, y)` is `y < x`, which is
# the prelude's since `>` retired to Base's source (#2730), so the call reaches the program's `<`.
struct T
    x::Int
end
Base.:<(a::T, b::T) = a.x < b.x
println(T(1) < T(2))
println(T(1) > T(2))
