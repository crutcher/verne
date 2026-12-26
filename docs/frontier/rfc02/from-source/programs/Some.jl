# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0746 is one program asking for Some.
# which on the original calls selected some.jl:12.

# base/some.jl:11-13
struct Some{T}
    value::T
end

# Calls
println(Some(nothing).value)
println(Some(0).value)
println(Some(1).value)
println(Some(-1).value)
println(Some(2).value)
println(Some(-7).value)
println(Some(42).value)
println(Some(typemin(Int)).value)
println(Some(typemax(Int)).value)
