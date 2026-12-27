# crutcher/verne#2891 and #3108: functions marked "never throws" whose body asserts.
t(f, x) = try f(x) catch e; string("THROWS ", nameof(typeof(e))) end
r = Ref{Any}(1.5)
println("typeintersect: ", t(x -> (typeintersect(x[], Int); "goes on"), r))
println("morespecific: ", t(x -> (Base.morespecific(x[], Int); "goes on"), r))
println("_has_ancestor_typename: ", t(x -> (Base._has_ancestor_typename(x[], Int.name); "goes on"), r))
none = Ref{Type{<:NamedTuple}}(NamedTuple{(),Tuple{}})
println("merge_types: ", t(x -> (Base.merge_types((:x,), x[], x[]); "goes on"), none))
ts = Type{<:Tuple}[Tuple{1,T} where T]
println("eltype: ", t(x -> (eltype(x[1]); "goes on"), ts))
