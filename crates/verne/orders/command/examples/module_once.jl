# The global of a module is shared: the second task may come before the first has written it, or after.
module M
done = false
finish() = (global done = true; 1)
end
f() = M.finish()
g() = M.done
const tasks = (f, g)
