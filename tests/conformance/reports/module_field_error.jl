# A field error on a type a user module declares (#2353): its report names the type with its module's name.
module M
struct S
    x::Int
end
end
println(M.S(1).x)
M.S(1).w
