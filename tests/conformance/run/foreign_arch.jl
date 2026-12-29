# `Sys.ARCH`'s foreign call (sysinfo.jl:92): the reference binding answers `:x86_64` (#2479).
println(1)
println(ccall(:jl_get_ARCH, Any, ()))
