# What the scripts of this folder share: the calls of DRAW.md by the number of their signature, and the families of vectors.
include(joinpath(ENV["DEFINITION"],"tools","export.jl"))
using .Export
const T = Export.K
const V = Vector{Int64}
function args(k,a)
    f = ((),(iszero,),(+,),(identity,+),(identity,),(iszero,),(iszero,),
         (isodd,),(isnegative,),(abs,),(iszero,+))[k]
    Any[f...,a,(k==6 ? (1,) : k==7 ? (length(a),) : ())...]
end
family(n,r) = (collect(1:n),zeros(Int,n),fill(7,n),collect(n:-1:1))[r]
function edge(fr,x)
    x isa Core.GotoNode && x.label <= fr.pc && return x.label
    x isa Core.GotoIfNot && x.dest <= fr.pc && !T.value(fr,x.cond) && return x.dest
    0
end
