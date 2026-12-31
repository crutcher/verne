# One position of a range, for each integer type of the index; past the end, 0 and negative ones throw with the index as given (#4451).
at(r, i) = try r[i] catch e; e isa BoundsError ? (:BoundsError, e.i) : e end
for i in (1, Int8(1), UInt8(1), Int16(1), UInt16(1), Int32(1), UInt32(1), Int128(1), big(1))
    println(at(-5:5, i), " ", at(0:3, i))
end
println(at(-5:5, UInt(12)), " ", at(-5:5, UInt(0)), " ", at(-5:5, typemax(UInt64)), " ", at(-5:5, UInt128(12)))
println(at(-5:5, Int8(-1)), " ", at(-5:5, Int128(12)), " ", at(-5:5, big(12)), " ", at(1:0, UInt(1)))
