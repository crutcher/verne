# `Sys.SC_CLK_TCK`'s foreign call (sysinfo.jl:173): the reference binding answers 100 (#2479), here by
# `@ccall`. Base writes `Clong`, which is `Int64` on the reference platform (Verne holds no `Clong` yet,
# R2500).
# The binary answers it through `Hosted` (#2481); cli's `interpret`, which this test runs, doesn't yet.
# Lifted by: #2481
println(1)
println(@ccall(jl_SC_CLK_TCK()::Int64))
