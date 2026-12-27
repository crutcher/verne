# `export` and `public` at the top level and in modules (#2354): each declares its names in the module it
# runs in, a name may be declared again the same way, and a name needn't be bound. Operators, macro names
# and `var"…"` names declare as names.
module M
export f, g
public h
export f
f() = 1
h() = 2
module N
public a, b
public a
export c
end
end
export q, q
public r, r
export +, @m, var"x y"
println(M.f(), " ", M.h())
