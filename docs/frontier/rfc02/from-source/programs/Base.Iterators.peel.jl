# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0412 is one program asking for Base.Iterators.peel.
# which on the original calls selected iterators.jl:725.

# base/iterators.jl:669-672
struct Rest{I,S}
    itr::I
    st::S
end

# base/iterators.jl:696
rest(itr,state) = Rest(itr,state)

# base/iterators.jl:725-730
function peel(itr)
    y = iterate(itr)
    y === nothing && return y
    val, s = y
    val, rest(itr, s)
end

# Calls
v0 = peel("")
println(v0 === nothing ? nothing : (v0[1], v0[2].st))
v1 = peel("a")
println(v1 === nothing ? nothing : (v1[1], v1[2].st))
v2 = peel("é")
println(v2 === nothing ? nothing : (v2[1], v2[2].st))
v3 = peel("ab cd")
println(v3 === nothing ? nothing : (v3[1], v3[2].st))
v4 = peel("βγ")
println(v4 === nothing ? nothing : (v4[1], v4[2].st))
v5 = peel("a\nb")
println(v5 === nothing ? nothing : (v5[1], v5[2].st))
