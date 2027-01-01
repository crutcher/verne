# A literal among a signature type's parameters (#2088): lowering applies `Core.apply_type(NTuple, 2,
# Int)` as 1.14 does; `NTuple` with an `Int` length is a tuple of that many elements (#2611).
println(0)
f(x::NTuple{2, Int}) = x[1] + x[2]
println(f((1, 2)))
