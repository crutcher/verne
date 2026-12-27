# Internal: the index is the caller's duty.
drop(t) = (Base.__safe_getindex(t[], 5); "goes on")
println(try drop(Ref{Any}((1,))) catch e; string("THROWS ", nameof(typeof(e))) end)
