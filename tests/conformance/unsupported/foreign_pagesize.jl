# `Sys.PAGESIZE`'s foreign call (sysinfo.jl:176): the reference binding answers 4096 (#2479). Base
# writes `Clong`, which is `Int64` on the reference platform (Verne holds no `Clong` yet, R2500).
# The binary answers it through `Hosted` (#2481); cli's `interpret`, which this test runs, doesn't yet.
# Lifted by: #2481
println(1)
println(Int(ccall(:jl_getpagesize, Int64, ())))
