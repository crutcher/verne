# A `baremodule` sees Core's names and not Base's: `Rational`, a type of Base's, is free in it (#2910).
baremodule M
Rational(x) = x
Dict(x) = x
end
println(M.Rational(3), " ", M.Dict(4))
module N
function Int8 end
Int8(x::String) = 5
end
println(N.Int8("a"), " ", N.Int8 === Int8, " ", Int8(6))
