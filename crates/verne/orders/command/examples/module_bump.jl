# The same where the search gives up: two tasks count in a module, each only if it sees the third's write.
module M
n = 0
bump() = (global n = n + 1; n)
end
mutable struct C
    x::Int64
end
const c = C(0)
f() = c.x == 1 ? M.bump() : 0
g() = (c.x = 1; 0)
const tasks = (f, f, g)
