function f(n); b = 21; while 0 < n; if b < n; n = n - b; else; t = n; n = b - n; b = t; end; end; b; end
# want: 7
println(f(14))
rem(x::Int64, y::Int64) = 1
function caller(n)
    # want: 7
    println(f(n))
    eval(:(f(n) = 99))
    # want: 7
    println(f(n))
    # want: 99
    println(Base.invokelatest(f, n))
    # want: 7
    println(f(n))
end
caller(14)
# want: 99
println(f(14))
