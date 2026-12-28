# Give each definition history a fresh function. The perturbed one is
# called for the first time only after the third method has gone away.
@assert VERSION == v"1.14.0-rc1"

f(::Type{>:Tuple{Any,T}}) where T<:Union{} = 1
f(::Type{>:Tuple{Int,Int}}) = 2

g(::Type{>:Tuple{Int,Int}}) = 2
g(::Type{>:Tuple{Any,T}}) where T<:Union{} = 1

h(::Type{>:Tuple{Any,T}}) where T<:Union{} = 1
h(::Type{>:Tuple{Int,Int}}) = 2
h(::Type{Any}) = 3
third = which(h, (Type{Any},))
Base.delete_method(third)
@assert length(methods(h)) == length(methods(f)) == 2
@assert (f(Any), g(Any)) == (2, 1)
result = try
    h(Any)
catch err
    err isa MethodError && err.f === h && occursin("ambiguous", sprint(showerror, err)) || rethrow()
    :ambiguous
end
@assert result === :ambiguous
println("Original ", f(Any), ", reversed ", g(Any), ", after deletion ", result)
