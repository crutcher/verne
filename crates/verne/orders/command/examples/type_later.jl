# The second task waits, and then makes a tuple of a type that wasn't there. Neither part comes to an end, and nothing is claimed.
mutable struct C
    x::Int64
end
const c = C(0)
size_of(t) = 1
size_of(t::Tuple) = 2
f() = (c.x = 1; 1)
function g()
    while c.x == 0
    end
    size_of((c.x, 0x01, 2.0, 'a', true))
end
const tasks = (f, g)
