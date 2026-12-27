# `Sys.PAGESIZE`'s foreign call (sysinfo.jl:176): the reference binding answers 4096 (#2479), once the
# cli answers through it. Base writes `Clong`, which is `Int64` on the reference platform
# (Verne holds no `Clong` yet, R2500).
# Lifted by: #2481
println(1)
println(Int(ccall(:jl_getpagesize, Int64, ())))
