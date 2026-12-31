# A keyword expression may rebind a name already passed (#3596, case 0015).
f(a; b=0, c=0) = (a, b, c)
x = 1
println(f(x; b=(x=2)))
let x = 3
    println(f(x, b=x; c=(x=4)), x)
    println(f(b=x, (x=5; x); c=x), x)
end
