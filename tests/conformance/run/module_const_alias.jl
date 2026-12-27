# A constant in Main named as a user module's type, bound to it (#2353, #2844): Main then sees the type by
# its name, so rc1's `show_type_name` prints it bare (`S(1)`), where before the constant it printed
# `Main.M.S(1)`. A function's alias by another name leaves `typeof` qualified, as Main has no binding of
# the function's own name.
module M
f() = 1
struct S
    x
end
end
println(M.S(1))
const S = M.S
println(S(1))
println(S)
const g = M.f
println(typeof(g))
