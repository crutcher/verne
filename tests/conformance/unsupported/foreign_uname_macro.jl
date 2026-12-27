# c.jl's foreign call (c.jl:104, whether `Cwchar_t` is Windows'), by `@ccall` inside a function: the
# reference binding answers `:Linux` (#2479).
# The binary answers it through `Hosted` (#2481); cli's `interpret`, which this test runs, doesn't yet.
# Lifted by: #2481
k() = @ccall(jl_get_UNAME()::Any)
println(1)
println(k())
