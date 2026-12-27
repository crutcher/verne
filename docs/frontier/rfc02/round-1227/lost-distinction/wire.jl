# A client that never reads a field. Measure bytes in a fresh buffer.
using Serialization
const A = Tuple{T,T} where T
const B = Tuple{T,T} where T
const C = Tuple{S,S} where S
const U = (A, A)
const W = (A, B)
const Z = (A, C)

function nbytes(t)
    io = IOBuffer()
    serialize(io, t)
    position(io)
end

wire(p::Bool) = nbytes(p ? U : W)
control(p::Bool) = nbytes(p ? U : Z)
@assert U === W && U !== Z
direct = (nbytes(U), nbytes(W))
via = (wire(true), wire(false))
control_pair = (control(true), control(false))
println("Serialization direct $direct, branch $via, renamed $control_pair")
@assert direct == control_pair == (40, 54)
@assert via == (only(ARGS) == "min" ? direct : (40, 40))
