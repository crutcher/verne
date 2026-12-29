# Arithmetic and logic on `missing` (#3194): rc1's `base/missing.jl` gives `+`, `-`, `!` and the rest
# methods of `Missing` by `@eval` loops, which the prelude doesn't hold yet, so a builtin's `MethodError`
# on `missing` is refused (R1518).
# Lifted by: #3194
println(missing == 1)
println(missing + 1)
