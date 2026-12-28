# Setting an immutable struct's field, the struct in a module (#3252): rc1's setfield! error names the
# type by its bare name (`S`, not `Main.M.S`), at any depth.
module M
struct S
    x::Int
end
module N
struct S2
    x::Int
end
end
end
try
    setfield!(M.S(1), :x, 2)
catch e
    println(e.msg)
end
try
    M.N.S2(1).x = 2
catch e
    println(e.msg)
end
try
    setfield!(M.S(1), 1, 2)
catch e
    println(e.msg)
end
println(M.S(1))
