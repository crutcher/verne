# A program that defines a closure with a field (#3385) still reports its other calls: the closure's method
# is over an open type, `var"#adder##0#adder##1"{T} where T`, which the two candidates don't share.
function adder(n)
  x -> x + n
end
f(x::Int, y::Any) = 1
f(x::Any, y::Int) = 2
println(adder(3)(4))
f(1, 2)
