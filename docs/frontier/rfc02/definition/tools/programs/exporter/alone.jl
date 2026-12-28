# Nothing here is defined before the program does it. Then it gives other meanings to names that lower.jl, wrapped.jl and the exporter use themselves.
println(filter(n -> isdefined(Main, n), [:t001, :Driver, :Export, :Prelude, :Toy, :ScriptSetup, :Serialization, :YARDSTICK_STEPS, :YARDSTICK_COUNT, :save_step!,
    :statements!, :prepare!, :main, :own, :docs, :text, :sources, :prefix, :inputs, :yardstick_input, :yardstick_shows, :yardstick_fails]))
Export, Prelude, Serialization, docs, inputs, steps = 1, 2, 3, 4, 5, 6
struct ScriptSetup end
println(Export + Prelude + Serialization + docs + inputs + steps, ScriptSetup())
+(x, y) = 1
push!(x, y) = 2
serialize(x, y) = 3
write(x, y) = 4
getindex(x, y) = 5
Ref(x) = 6
length(x) = 7
open(x, y) = 8
map(f, x) = 9
println(x, y) = 10
Base.println([1 + 2, push!(3, 4), serialize(1, 2), write(1, 2), getindex(1, 2), Ref(5), length([6]), open(1, 2), map(1, 2), println(1, 2)])
