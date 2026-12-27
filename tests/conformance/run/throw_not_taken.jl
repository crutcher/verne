# `throw` behind a branch that is not taken (#2732), and `throw` as a value: Core's builtin.
f(x) = x < 0 ? throw(x) : x + 1
println(f(1))
println(throw)
println(typeof(throw))
println(isa(throw, Core.Builtin))
println(Core.throw === throw)
