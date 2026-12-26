# `v[:]` of a tuple or a range is the value itself, as Base's `getindex(t::Tuple, ::Colon)` and
# `getindex(r::AbstractRange, ::Colon)` give it (#2555; Julia's test/tuple.jl:191-193).
println((1, 2)[:])
println(getindex((1, 9, 9, 3), :) === (1, 9, 9, 3))
println(()[:] === ())
println(typeof((1, 2.0)[:]))
t = (1, (2, 3))
println(t[:] === t)
println((1:3)[:])
println((3:1)[:])
println(getindex(2:5, :) === 2:5)
