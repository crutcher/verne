# A method's static parameter bound to `Val`'s value parameter (#2607): `f(::Val{N}) where {N}` called on
# `Val(2)`. Dispatch gives up on `Val{2} <: Val{N}` (R1580): the open store's decision can't yet let a
# where variable stand for a value (#1823).
# Lifted by: #1823
println(0)
f(::Val{N}) where {N} = N + 1
println(f(Val(2)))
