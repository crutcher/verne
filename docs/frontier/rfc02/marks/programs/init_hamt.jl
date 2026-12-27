# Internal: only by calling `init_hamt` itself.
drop(v) = (Base.HashArrayMappedTries.init_hamt(Int, Int, v[], 2); "goes on")
check(v) = try Base.HashArrayMappedTries.init_hamt(Int, Int, v[], 2); "no error" catch; "caught" end
v = Ref(1.5)
println(try drop(v) catch e; string("THROWS ", nameof(typeof(e))) end, " | ", check(v))
