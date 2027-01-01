# What the used modules offer is compared, and followed through the modules that pass it on, at the reader's
# version (#3824, #3054): `f` started before the constants that it makes, and `g` starts after them.

# Two bindings with one value are one name; a function that sees them part still reads the one.
module A1
export x
const x = 5
end
module B1
export x
const x = 5
end

# Two that differ are ambiguous, also once they have become one value.
module A2
export y
const y = 5
end
module B2
export y
const y = 6
end

# Two big numbers may be one object or two, which is asked only at a version that holds them.
module A3
export z
const z = 5
end
module B3
export z
const z = 5
end

# An import that a module exports is its source, as that stands.
module S4
const v = 1
end
module A4
import ..S4: v
export v
end
module B4
export v
const v = 1
end

# Modules that pass a name on, in a cycle.
module S5
export w
const w = 1
end
module Q5
export w
module P
using ..Q5
export w
end
using .P
using ..S5
end

using .A1, .B1, .A2, .B2, .A3, .B3, .A4, .B4, .Q5

function f()
    println(x, " ", z, " ", v, " ", w)
    println(try y catch; "ambiguous" end)
    Core.declare_const(B1, :x, 6)
    Core.declare_const(B2, :y, 5)
    Core.declare_const(A3, :z, big(7))
    Core.declare_const(B3, :z, big(7))
    Core.declare_const(S4, :v, 2)
    Core.declare_const(S5, :w, 2)
    println(x, " ", z, " ", v, " ", w)
    println(try y catch; "ambiguous" end)
end
f()

function g()
    println(try x catch; "ambiguous" end)
    println(y)
    println(try v catch; "ambiguous" end)
    println(w)
end
g()
