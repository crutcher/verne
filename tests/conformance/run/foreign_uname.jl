# Base.jl's first foreign call (Base.jl:24, the OS it builds for): the reference binding answers
# `:Linux` (#2479); `println` writes a `Symbol` bare.
println(1)
println(ccall(:jl_get_UNAME, Any, ()))
