# An index of type UInt64 or UInt128 reaches a negative element of a range (#4451).
at(r, i) = try r[i] catch e; e isa BoundsError ? (:BoundsError, e.i) : e end
println(at(-5:5, UInt(1)), " ", at(-5:5, UInt128(1)))
println(at(-5:5, UInt(5)), " ", at(-5:5, UInt(6)), " ", at(-5:5, UInt(11)))
println(at(-5:-3, UInt128(3)), " ", at(typemin(Int):-1, UInt(1)))
