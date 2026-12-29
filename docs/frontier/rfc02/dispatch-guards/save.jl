# The union signature is hidden by narrower winners, but invoke can select it.
@assert VERSION == v"1.14.0-rc2"
using Serialization
v = let
    pick(::Int) = 1
    pick(::String) = 2
    pick(::Union{Int,String}) = 3
    pick
end
io = IOBuffer()
serialize(io,v)
w = deserialize(seekstart(io))
@assert v(1) == w(1) == 1 && v("a") == w("a") == 2
@assert invoke(v,Tuple{Union{Int,String}},1) == 3
lost = try
    invoke(w,Tuple{Union{Int,String}},1)
    false
catch e
    e isa MethodError && e.f === w || rethrow()
    true
end
@assert lost
println("Round trip kept both ordinary calls but lost explicit invoke")
