# A quoted symbol among a signature type's parameters (#2088): lowering applies `Core.apply_type(Val,
# :a)` as 1.14 does, and dispatch picks the method by `Val`'s parameter (#2607).
println(0)
f(::Val{:a}) = 1
f(::Val{:b}) = 2
println(f(Val(:b)))
