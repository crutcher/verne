# Main's own `include` (#2563): Verne doesn't run it yet, so its read is refused, not `UndefVarError`.
# Lifted by: #2355
println(1)
f = include
println(f === include)
