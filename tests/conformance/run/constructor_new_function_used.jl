# A method defined on a name that a used module exports makes a new function, though the name is a type
# there (#2910): rc1 adds it to a type only when the name comes to one binding, a constant.
module A
export P
struct P
    a::Int
end
end
# A global that isn't constant.
module M1
export T
T = Int64
end
module N1
using ..M1
T(x::String) = 1
end
println(N1.T("a"), " ", N1.T === M1.T)
# A type with a name of Base's: the two clash, so neither is seen.
module M2
export Int8
struct Int8
    a::Int
end
end
module N2
using ..M2
Int8(x::String) = 2
end
println(N2.Int8("a"), " ", N2.Int8 === M2.Int8, " ", N2.Int8 === Int8)
# Two modules' own types.
module M3
export P
struct P
end
end
module N3
using ..A, ..M3
P(x::String) = 3
end
println(N3.P("a"), " ", N3.P === A.P, " ", N3.P === M3.P)
# A function that the used module imported.
module M4
export g
g(x) = 0
end
module M5
import ..M4: g
export g
end
module N5
using ..M5
g(x) = 5
end
println(N5.g(1), " ", M4.g(1))
# A name that is exported and bound by nothing.
module M6
export zork
end
module N6
using ..M6
zork(x) = 6
end
println(N6.zork(1))
