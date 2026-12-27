# A docstring on a module (#2828), as every stdlib package's `src/PKG.jl` starts: the module is made
# and run as it would be without the docstring. A nested module's docstring is the same; a
# `baremodule`'s too.
"""
    M

A module.
"""
module M
f() = 1
"""
    N

Nested.
"""
module N
g() = 2
end
end
println(M.f())
println(M.N.g())
"B"
baremodule B
x = 3
end
println(B.x)
println(M)
