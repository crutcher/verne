# A constant in Main named as a user module's type, bound to it (#2353): Main then sees the type by its
# name, so rc1's `show_type_name` prints it bare (`S(1)`), where Verne keeps its module's name. Refused
# until visibility from Main is decided when a name prints.
# Lifted by: #2354
module M
struct S
    x
end
end
println(M.S(1))
const S = M.S
println(S(1))
