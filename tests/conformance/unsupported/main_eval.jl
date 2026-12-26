# Every module binds its own `eval` and `include` (1.14: `Core.EvalInto(Main)` and
# `Base.IncludeInto(Main)`, both constant). Verne doesn't run them yet, so a read of either is refused,
# not `UndefVarError` (#2563).
# Lifted by: #2581
println(1)
println(eval(:(1 + 2)))
