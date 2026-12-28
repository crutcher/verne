# What `catch e` sees (#2898): Base's own `ErrorException` or `ArgumentError` as Base's instance (`throw` of
# one gives base's own exception, #2884, and the catch sees it again as Base's struct), and a thrown value
# as thrown. `error("x")` itself is #2978's.
try
    throw(ErrorException("x"))
catch e
    println(e)
end
try
    throw(ErrorException("y"))
catch e
    println(e.msg)
    println(e isa ErrorException)
    println(e isa Exception)
    println(typeof(e))
end
try
    throw(ArgumentError("z"))
catch e
    println(e)
    println(e.msg)
end
try
    throw(42)
catch e
    println(e + 1)
end
struct MyErr
    code::Int
end
try
    throw(MyErr(7))
catch e
    println(e.code)
end
f(x) = x < 0 ? throw(ErrorException("negative")) : x
g(x) = try
    f(x)
catch e
    e.msg
end
println(g(-3))
println(g(4))
