# c.jl's foreign call (c.jl:104, whether `Cwchar_t` is Windows'), by `@ccall` inside a function: the
# reference binding answers `:Linux` (#2479).
k() = @ccall(jl_get_UNAME()::Any)
println(1)
println(k())
