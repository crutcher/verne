# The operator can be a local or an argument. A compound middle runs once (#2265).
no(a, b) = false
let (<) = no
    println(1 < 2 < 3)
end
g(<, a, b, c) = a < b < c
println(g(no, 1, 2, 3))
p(x) = (print(x); x)
println(p(1) < p(2) <= p(3) < p(4))
println(p(3) < p(2) < p(4))
println(p(3) < p(2) < p(4) .< p(5))
println(1 .< 2 < 3 .< 4)
