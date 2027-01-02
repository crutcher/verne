# The tasks are a function of a module, under another name in Main. An update may be lost.
module M
n = 0
f() = (global n = n + 1; 1)
end
const f = M.f
const tasks = (f, f)
check() = M.n == 2
