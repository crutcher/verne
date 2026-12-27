# Lot 6, fourth world. Can a package reader recover all additions from methods(f)?
f(::Any, ::Vararg{Int}) = 0
f(::Any, ::Int) = 1
f(::Any, ::String) = 2
f(::Any, ::Union{Int,String}) = 3

declarations = Method[]
Base.visit(Core.methodtable) do m
    m.module === Main && m.name === :f && push!(declarations, m)
end
listed = collect(methods(f))
missing_method = only(setdiff(declarations, listed))
@assert missing_method.sig == Tuple{typeof(f), Any, Union{Int,String}}
println("Lot 6 at world 4 has ", length(declarations), " declarations. methods(f) lists ", length(listed), ".")
println("It omits ", missing_method.sig)
