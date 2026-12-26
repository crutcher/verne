# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0041 is one program asking for zip.
# which on the original calls selected iterators.jl:379.

# base/iterators.jl:336-338
struct Zip{Is<:Tuple}
    is::Is
end

# base/iterators.jl:379
zip(a...) = Zip(a)

# Calls
println(zip(1:0, 1:3).is)
println(zip(1:1, 1:3).is)
println(zip(-2:2, 1:3).is)
println(zip(0:5, 1:3).is)
println(zip(4:9, 1:3).is)
println(zip(-5:-2, 1:3).is)
