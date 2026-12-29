# `==` of tuples that hold a program's values (#2992): rc1's tuple `==` compares the elements by `==`,
# which reaches the program's method; the builtin compares them by its own, so it is refused (R1517).
# Lifted by: #2992
struct M3
    x::Int
end
Base.:(==)(a::M3, b::M3) = a.x % 3 == b.x % 3
println(M3(1) == M3(4))
println((M3(1), 2) == (M3(4), 2))
