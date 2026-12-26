# A `baremodule` (#2353) sees Core's exports, by its implicit `using Core`, and not Base's: its globals and
# methods run, `Int64`, `nothing` and `Core` are Core's, and `eval`, `include` and `Base` aren't defined in it.
baremodule B
x = 1
f(y) = y
t = Int64
n = nothing
end
println(B.x)
println(B.f(2))
println(B.t)
println(B.n === nothing)
println(parentmodule(B))
println(isdefined(B, :eval), isdefined(B, :include), isdefined(B, :Base), isdefined(B, :Core))
println(isdefined(B, :Int64), isconst(B, :x), isconst(B, :Tuple))
println(B.Core)
module M
end
println(isdefined(M, :Base), isdefined(M, :Core))
