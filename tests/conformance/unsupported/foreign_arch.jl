# `Sys.ARCH`'s foreign call (sysinfo.jl:92): the reference binding answers `:x86_64` (#2479).
# The binary answers it through `Hosted` (#2481); cli's `interpret`, which this test runs, doesn't yet.
# Lifted by: #2481
println(1)
println(ccall(:jl_get_ARCH, Any, ()))
