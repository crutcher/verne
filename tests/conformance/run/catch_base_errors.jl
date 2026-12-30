# A catch sees Verne's own `DivideError`, `OverflowError` and `DomainError` as Base's instances (#2953):
# `typeof`, `isa`, the fields and printing match rc1, and `throw` of one caught is the same exception.
try
    div(1, 0)
catch e
    println(typeof(e), " ", e isa DivideError, " ", e isa Exception)
    println(e)
end
try
    parse(Int, "99999999999999999999")
catch e
    println(typeof(e), " ", e isa OverflowError)
    println(e.msg)
end
try
    p = -1
    2^p
catch e
    println(typeof(e), " ", e isa DomainError)
    println(e.val, " ", e.msg)
end
try
    try
        rem(5, 0)
    catch e
        throw(e)
    end
catch e2
    println(e2 isa DivideError)
end
println(DivideError() isa Exception)
println(OverflowError("x").msg)
println(DomainError(3, "bad").val)
