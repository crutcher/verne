# A program's own function shows with its module (#2353), as rc1's `show_function` writes one that a module
# using only Base can't see: Main's as `Main.f`, a user module's as `Main.M.f`; `print` and `string` write
# it bare, and its type is `typeof(f)` in Main, `typeof(Main.M.g)` for a user module's.
f(x) = x
module M
g(x) = x + 1
module N
h() = 0
end
end
println(f)
println((f, 1))
println(repr(f))
println(string(f))
println(M.g, " ", (M.g, M.N.h))
println(repr(M.g))
println(typeof(f), " ", typeof(M.g))
println(Tuple{typeof(M.N.h)})
println("$(M.g)")
println(M.g(1))
