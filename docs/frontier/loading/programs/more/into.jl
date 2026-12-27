module M
end
Core.eval(M, :(x = 17))
println(M.x)
println(isdefined(Main, :x))
