function f(n); b = 21; while 0 < n; if b < n; n = n - b; else; t = n; n = b - n; b = t; end; end; b; end
caller(n) = f(n)
# want: 7
println(caller(14))
rem(x::Int64, y::Int64) = 1
# want: 7
println(caller(14))
(<)(x::Int64, y::Int64) = false
# want: 21
println(caller(14))
f(n) = 99
# want: 99
println(caller(14))
