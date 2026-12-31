# What a module offers through `using` is looked for at the reader's version (#3824): `A`'s `first` is Base's
# own function for `f`, which started before the constant, and another value for a read made after it.
module A
export first
const first = Main.first
end
using .A
function f()
    println(first === 5)
    Core.declare_const(A, :first, 5)
    println(first === 5)
    println(first((7, 8)))
end
f()
println(try first === 5 catch; "ambiguous" end)
