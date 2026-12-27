# A new method on the delegated call leaves the outer method intact.
module M
const K = 1
outer = which(include, (String,))
function Base.include(::typeof(identity), m::Module, path::String)
    println("inner ", nameof(m))
    Core.eval(m, :(const K = 2))
end
@assert outer === which(include, (String,))
begin
    include("new_value.jl")
    println(K)
end
println(K)
end
