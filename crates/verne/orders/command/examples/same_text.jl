# Two ends that read alike: both tasks give the same object, and it holds 1 or 2.
mutable struct C
    x::Int64
end
const c = C(0)
f() = (c.x = 1; c)
g() = (c.x = 2; c)
const tasks = (f, g)
