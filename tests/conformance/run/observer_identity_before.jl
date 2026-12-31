# Identity after an earlier allocation (#4037).
mutable struct C
    x::Int
end
C(1)
a = C(2)
b = C(2)
println(a === a, " ", a === b)
