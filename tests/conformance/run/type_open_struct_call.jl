# A method over `Type{P{T}} where T`, a declared type name's open instance (#1236), called on `P{Int}`:
# dispatch matches `Type{P{T}}` against the type value and reads `T` from the checked choice (#1503, #3159).
struct P{T}
    x::T
end
g(::Type{P{T}}) where T = T
println(g(P{Int}))
