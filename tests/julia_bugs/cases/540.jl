U = Union{Int8,Int16,Int32}
A = Union{Int8,Int16}
B = Union{Int16,Int32}
C = Union{Int8,Int32}
L = Tuple{U,U,U}
R = Union{Tuple{A,A,A},Tuple{B,B,B},Tuple{C,C,C}}
v = (Int8(1), Int16(2), Int32(3))
println((v isa L, v isa R))
println(L <: R)
