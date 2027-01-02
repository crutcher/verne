# One end, since no task gives c and nothing is printed; but c holds 1 or 2 then, and the output says that there are two states.
mutable struct C
    x::Int64
end
const c = C(0)
f() = (c.x = 1; nothing)
g() = (c.x = 2; nothing)
const tasks = (f, g)
