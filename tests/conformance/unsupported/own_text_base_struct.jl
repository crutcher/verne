# One of Base's own structs inside a program's (#1071): `LineNumberNode` has a `show` of its own, `:(#= f:1 =#)`, and
# the default text would be wrong (R4611).
# Lifted by: #4424
struct H
    x
end
println(H(1))
println(H(LineNumberNode(1, :f)))
