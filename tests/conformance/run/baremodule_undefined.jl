# A name a `baremodule` doesn't bind, that neither Core nor Base has, is undefined in it (#2353).
baremodule B
g() = zz
end
println(1)
B.g()
