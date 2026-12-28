# `Core.sizeof` of a struct (#3152): rc1's `jl_f_sizeof` gives its layout's size, but Verne doesn't lay out
# a struct's fields, so it is refused (R2049), as are a tuple type, a union and a kind.
# Lifted by: #3152
struct Point
    x::Int
    y::Int
end
println(Core.sizeof(Int))
println(Core.sizeof(Point))
