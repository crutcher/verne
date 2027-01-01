# A closure that captures an argument of its enclosing function (#1578's layer 4, #1658, #3385).
println(1)
k = 3
function adder(n)
    x -> x + n
end
println(adder(k)(2))

# The closure's method is over an open type, `var"#adder##0#adder##1"{T} where T`, which no other call
# reaches: a type with parameters is an argument like any other.
f(T) = 7
println(f(Vector))
