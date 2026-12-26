# A method's own `global x` of its argument `x` is a syntax error from lowering too (#1054).
println(1)
function f(x)
    global x
    1
end
