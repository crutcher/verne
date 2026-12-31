x = (_ = (println(1); 7))
println(x)
f() = (println(2); (1, 3))
_, y = f()
println(y)
global __ = 8
___::Missing = 9
println(isdefined(Main, Symbol("_")))
println(isdefined(Main, Symbol("__")))
println(isdefined(Main, Symbol("___")))
