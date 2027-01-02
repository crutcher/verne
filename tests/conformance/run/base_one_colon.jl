# Base has one colon: `Colon` is the type of `:`, and `Colon()` is `:` itself (#4545). Its source declares
# them as a function's type and that function, so the builtin value is the one the prelude names.
pick(x::Colon) = "colon"
pick(x) = "other"
println(pick(:), " ", pick(Colon()), " ", pick(1))
println(Colon() === :, " ", (:) isa Colon, " ", typeof(:) === Colon)
println(Colon)
println((1:3)[Colon()], " ", (1:3)[:])
println(Colon()(1, 3) === 1:3)
