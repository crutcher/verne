# How 1.14 lowers a tail call: `%i = call; return %i`; `#self#` in the default-filling method; a slot store inside `try`.
f(n::Int) = n == 0 ? 0 : f(n - 1)
g(n, acc=0) = n == 0 ? acc : g(n-1, acc+n)
h(x) = try; x == 0 ? 0 : h(x-1); finally; println(); end
for (fn, T) in ((f, (Int,)), (g, (Int,)), (g, (Int, Int)), (h, (Int,)))
    println(fn, T, ":"); println(only(code_lowered(fn, T)))
end
# Tail calls that are not adjacent `%i = call; return %i`: a local's store, then its return; a join after a branch.
k(n::Int) = (x = k2(n); x)
k2(n::Int) = n
j(c::Bool, n::Int) = (r = c ? k2(n) : k(n); return r)
for (fn, T) in ((k, (Int,)), (j, (Bool, Int)))
    println(fn, T, ":"); println(only(code_lowered(fn, T)))
end
