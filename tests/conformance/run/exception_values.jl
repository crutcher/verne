# Core's `Exception`, `ErrorException` and `ArgumentError` as values (#2732, layer 2): rc1's own
# definitions from boot.jl, run by the prelude.
e = ErrorException("x")
println(e)
println(typeof(e))
println(e.msg)
println(e isa Exception)
println(ErrorException <: Exception)
a = ArgumentError("bad")
println(a)
println(a isa Exception, " ", a isa ErrorException)
println((e, a))
println(e === ErrorException("x"))
struct MyError <: Exception
    code::Int
end
println(MyError(3) isa Exception)
f(x::Exception) = 1
f(x) = 2
println(f(e), f(a), f(MyError(1)), f(3))
