# Base.jl's first foreign call (Base.jl:24, the OS it builds for): the reference binding answers
# `:Linux` (#2479); `println` writes a `Symbol` bare.
# The binary answers it through `Hosted` (#2481); cli's `interpret`, which this test runs, doesn't yet.
# Lifted by: #2481
println(1)
println(ccall(:jl_get_UNAME, Any, ()))
