# `Sys.ARCH`'s foreign call (sysinfo.jl:92): the reference binding answers `:x86_64` (#2479), once the
# cli answers through it.
# Lifted by: #2481
println(1)
println(ccall(:jl_get_ARCH, Any, ()))
