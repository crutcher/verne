# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0037 is one program asking for Val.
# which on the original calls selected essentials.jl:1203.

# base/essentials.jl:1199-1203
struct Val{x}
    Val{x}() where {x} = new()
end

Val(x) = Val{x}()

# Calls
println(typeof(Val(-1)))
println(typeof(Val(0)))
println(typeof(Val(2)))
println(typeof(Val(3)))
println(typeof(Val(5)))
println(typeof(Val(true)))
println(typeof(Val(false)))
