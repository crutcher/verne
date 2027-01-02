# `Core.Typeof(x)` is `Type{x}` for a type and `typeof(x)` for anything else (#4641; boot.jl).
struct S
    x::Int
end
for v in (1, 1.5, "a", 'c', :s, nothing, S(1), (1, "b"), Int, S, String, Tuple{Int,String}, Any)
    println(Core.Typeof(v))
end
println(Core.Typeof(Int) === Type{Int}, " ", Core.Typeof(sin) === typeof(sin))
