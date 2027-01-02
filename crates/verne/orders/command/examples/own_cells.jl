# Each task adds one to a cell of its own.
mutable struct C
    x::Int64
end
const c = C(0)
const d = C(0)
add_c() = (c.x = c.x + 1; 1)
add_d() = (d.x = d.x + 1; 1)
const tasks = (add_c, add_d)
check() = c.x == 1 && d.x == 1
