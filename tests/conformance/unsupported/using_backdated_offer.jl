# `A` exports `x` and binds nothing for it, and `B` offers one. A constant made in `A` while `f` runs is backdated to
# `f`'s version, but rc2 counts it as a second offer there only if it interprets `f` and `f` hasn't read `x` before:
# compiled it prints 1, interpreted "ambiguous".
# Lifted by: #3801
module A
export x
end
module B
export x
const x = 1
end
using .A, .B
function f()
    Core.declare_const(A, :x, 3)
    println(try x catch; "ambiguous" end)
end
f()
