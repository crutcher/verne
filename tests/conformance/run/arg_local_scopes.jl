# A scope inside a method may declare an argument's name: `let`, `for`, `while` and a method of its own
# (#1054); so may a destructured parameter's name be declared again, and `_` is no name.
f(x) = let
    local x = 2
    x
end
function g(x)
    s = 0
    for i in 1:2
        local x = i
        s += x
    end
    s + x
end
function h(x)
    k(y) = (local x = 10; x + y)
    k(x)
end
p((a, b)) = (local a; b)
q(_) = (local _; 3)
println(f(1), " ", g(100), " ", h(1), " ", p((1, 2)), " ", q(0))
