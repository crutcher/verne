# Two tasks add one to the same cell, three times each.
mutable struct C
    x::Int64
end
const c = C(0)
function add()
    i = 0
    while i < 3
        c.x = c.x + 1
        i = i + 1
    end
    1
end
const tasks = (add, add)
check() = c.x
