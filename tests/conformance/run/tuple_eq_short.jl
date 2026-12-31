# Only the first unequal pair matters. Different lengths settle equality before any pair.
println((0, 0x8000000000000000) == (1, 0x1p63))
println((0, Ref{<:Any}) <= (1, Ref))
println((0x8000000000000000, 1) == (0x1p63,))
println((a = Ref{<:Any},) == (b = Ref,))
