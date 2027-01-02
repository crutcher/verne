# Three tasks add one to the same cell.
mutable struct C
    x::Int64
end
const c = C(0)
add() = (c.x = c.x + 1; 1)
const tasks = (add, add, add)
check() = c.x
