# A struct with parameters declared in a module (#1236): rc1 prints it and its instances `Main.M.P`,
# `Main.M.P{Int64}`; the wrapper and its instances carry no module yet, so they would print bare.
# Lifted by: #1236
module M
struct P{T}
    x::T
end
end
println(M.P)
println(M.P{Int})
