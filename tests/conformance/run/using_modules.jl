# `using` of a program's own modules (#2354, layer 2). A module sees what the modules it uses export, by a
# relative path (`.A`, `..A`, `...A`) or a module path (`.P.Q`, `Main.A`), on each read: a later assignment
# in the exporting module is seen, and the module's own binding wins over an export. A name it doesn't
# export stays unseen. `using` again, of itself, of Base and of Core does nothing, and a `baremodule` that
# uses Base sees its exports.
module A
export a, b
a = 1
b = 2
c = 3
end
module User
using ..A
println(a, " ", b)
b = 20
println(b, " ", A.b)
println(isdefined(User, :c))
module Inner
using ...A
println(a)
end
using ..A, Base, Core
using ..User
end
A.a = 7
println(User.a)
module P
module Q
export q
q = 4
end
end
module R
using ..P.Q
println(q)
using Main.A
println(b)
end
using .A
println(a + b)
a = 100
println(a, " ", A.a)
baremodule Bare
using Base
println(1 + 1)
end
using Base, Core
using .A
println(b)
