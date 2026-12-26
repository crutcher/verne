# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0042 is one program asking for Base.Generator.
# which on the original calls selected generator.jl:33.

# base/generator.jl:32-35
struct Generator{I,F}
    f::F
    iter::I
end

# Calls
println(Generator(-, 1:0).iter)
println(Generator(-, 1:1).iter)
println(Generator(-, -2:2).iter)
println(Generator(-, 0:5).iter)
println(Generator(-, 4:9).iter)
println(Generator(-, -5:-2).iter)
