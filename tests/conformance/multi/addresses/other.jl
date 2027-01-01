word_one = Core.Intrinsics.bitcast(UInt, pointer_to(box_one))
println(word_one == word_two)
println(unsafe_load(Core.Intrinsics.bitcast(Ptr{Int64}, word_two)))
