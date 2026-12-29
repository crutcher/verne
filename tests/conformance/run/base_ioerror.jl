# Base's `IOError` (#2416, rc2's base/libuv.jl:86-90), the exception a failed write raises: Base doesn't
# export it, so it is `Base.IOError`; its constructor takes any string and integer and holds a `String` and
# an `Int32`; a catch sees what was thrown, fields and printing as rc2's, and `throw` of one caught is the
# same exception.
e = Base.IOError("write: broken pipe (EPIPE)", -32)
println(typeof(e), " ", e isa Exception)
println(e.msg)
println(e.code, " ", typeof(e.code))
println(e)
println(Base.IOError("m", 0x05).code)
try
    throw(e)
catch x
    println(typeof(x), " ", x isa Base.IOError)
    println(x.msg, " ", x.code)
    println(x)
end
f(c) = c < 0 ? throw(Base.IOError("open: no such file or directory (ENOENT)", c)) : c
try
    try
        f(-2)
    catch x
        throw(x)
    end
catch y
    println(y.code, " ", y.msg)
end
