# A method over `Type{P{T}} where T`, a declared type name's open instance (#1236), called on `P{Int}`:
# dispatch on `Type{…}` isn't decided yet.
# Lifted by: #1503
struct P{T}
    x::T
end
g(::Type{P{T}}) where T = T
println(g(P{Int}))
