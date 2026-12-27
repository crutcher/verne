# Observe the loaded bindings before invoking the entry point, once.
include(joinpath(@__DIR__, "..", "cases", "world.jl"))
binder(x) = getfield(getglobal(Main, x), :var)
function west_first(m)
    uses = ccall(:jl_module_usings, Any, (Any,), m)
    pair = filter(x -> x in (East, West), uses)
    @assert length(pair) == 2 && pair[1] !== pair[2]
    first(pair) === West
end
values_seen = (binder(:A) === binder(:Alias), binder(:A) === binder(:B),
               west_first(EW), west_first(WE), t001())
println(join(Int.(values_seen), " ∷ "), " ∷ []")
